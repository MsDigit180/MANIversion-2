import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  Plus,
  Trash2,
  Edit,
  Download,
  FileSpreadsheet,
  MapPin,
  BookOpen,
  Users,
  Layers,
  AlertTriangle,
  CheckCircle2,
  LayoutGrid,
  List,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Tutor, TutoringSession } from '../../types';
import { formatSessionHours, getCurrentFrenchDate, calculateWeeklyHours } from '../../utils/dateUtils';
import {
  DAYS_OF_WEEK,
  sortTutorSessions,
  calculateSlotDurationHours,
  addMinutesToTime,
  findScheduleOverlap,
  calculateScheduledWeeklyStats,
  downloadTutorTimetableCSV,
} from '../../utils/tutorScheduleUtils';
import { downloadTutorTimetablePDF } from '../../utils/pdfExportUtils';
import {
  calculateTutorWeeklySessions,
  getTutorStudentAssignedSubjects,
} from '../../utils/tutorAssignmentValidation';
import { extractTutoringGroups } from '../../utils/groupUtils';

interface TutorScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  tutor: Tutor | null;
}

type TargetMode = 'student' | 'group' | 'custom';
type ScheduleViewMode = 'grid' | 'list';

const LOCATION_SUGGESTIONS = [
  'Centre CAS-MANI (Niamey 2000)',
  'À domicile (Chez l’élève)',
  'En ligne / Visioconférence',
  'Annexe / Salle d’étude',
];

export const TutorScheduleModal: React.FC<TutorScheduleModalProps> = ({
  isOpen,
  onClose,
  tutor,
}) => {
  const { tutors, students, customGroups, updateTutor, showToast, campus } = useApp();

  // Toujours résoudre la version la plus récente de l'encadreur depuis le contexte
  const liveTutor = useMemo(() => {
    if (!tutor) return null;
    return (tutors || []).find((t) => t.id === tutor.id) || tutor;
  }, [tutors, tutor]);

  const [viewMode, setViewMode] = useState<ScheduleViewMode>('grid');
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Formulaire de création / édition de créneau
  const [targetMode, setTargetMode] = useState<TargetMode>('student');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [customTargetName, setCustomTargetName] = useState('');
  const [studentLevel, setStudentLevel] = useState('');
  const [subject, setSubject] = useState('');
  const [selectedDays, setSelectedDays] = useState<string[]>(['Lundi']);
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:30');
  const [location, setLocation] = useState('Centre CAS-MANI (Niamey 2000)');
  const [status, setStatus] = useState<TutoringSession['status']>('Planifiée');
  const [notes, setNotes] = useState('');

  const safeStudents = students || [];
  const allGroups = useMemo(
    () => extractTutoringGroups(safeStudents, tutors || [], customGroups),
    [safeStudents, tutors, customGroups]
  );

  // Élèves et groupes de l'encadreur (prioritaires dans les listes déroulantes)
  const tutorAssignedStudents = useMemo(() => {
    if (!liveTutor) return [];
    const assignedIds = new Set(liveTutor.assignedStudentIds || []);
    return safeStudents.filter(
      (s) =>
        assignedIds.has(s.id) ||
        Boolean(liveTutor.assignedStudentSubjects?.[s.id]?.length)
    );
  }, [liveTutor, safeStudents]);

  const otherActiveStudents = useMemo(() => {
    const assignedSet = new Set(tutorAssignedStudents.map((s) => s.id));
    return safeStudents.filter(
      (s) => !assignedSet.has(s.id) && s.tutoringStatus === 'Actif'
    );
  }, [safeStudents, tutorAssignedStudents]);

  const tutorAssignedGroups = useMemo(() => {
    if (!liveTutor) return [];
    return allGroups.filter(
      (g) =>
        g.tutors?.some((tu) => tu.id === liveTutor.id) ||
        customGroups?.some(
          (cg) =>
            cg.id.trim().toUpperCase() === g.id.trim().toUpperCase() &&
            cg.tutorIds?.includes(liveTutor.id)
        )
    );
  }, [allGroups, customGroups, liveTutor]);

  const otherGroups = useMemo(() => {
    const assignedSet = new Set(tutorAssignedGroups.map((g) => g.id));
    return allGroups.filter((g) => !assignedSet.has(g.id));
  }, [allGroups, tutorAssignedGroups]);

  // Réinitialiser le formulaire quand on ouvre sur un nouvel encadreur
  useEffect(() => {
    if (!isOpen || !liveTutor) return;
    setEditingSessionId(null);
    setSelectedDays(['Lundi']);
    setStartTime('16:00');
    setEndTime('17:30');
    setLocation('Centre CAS-MANI (Niamey 2000)');
    setStatus('Planifiée');
    setNotes('');
    setCustomTargetName('');

    if (tutorAssignedStudents.length > 0) {
      const firstStu = tutorAssignedStudents[0];
      setTargetMode('student');
      setSelectedStudentId(firstStu.id);
      setStudentLevel(firstStu.level || '');
      const assignedSubj = getTutorStudentAssignedSubjects(liveTutor, firstStu);
      setSubject(assignedSubj[0] || liveTutor.subjects?.[0] || '');
    } else if (tutorAssignedGroups.length > 0) {
      const firstGrp = tutorAssignedGroups[0];
      setTargetMode('group');
      setSelectedGroupId(firstGrp.id);
      setStudentLevel(firstGrp.level || '');
      setSubject(firstGrp.subjects?.[0] || liveTutor.subjects?.[0] || '');
    } else {
      setTargetMode('student');
      setSelectedStudentId('');
      setStudentLevel('');
      setSubject(liveTutor.subjects?.[0] || '');
    }
  }, [isOpen, liveTutor?.id]);

  // Auto-remplir niveau & matière quand l'élève change (hors mode édition)
  const handleSelectStudent = (stuId: string) => {
    setSelectedStudentId(stuId);
    const stu = safeStudents.find((s) => s.id === stuId);
    if (stu && liveTutor) {
      setStudentLevel(stu.level || '');
      const assignedSubj = getTutorStudentAssignedSubjects(liveTutor, stu);
      if (assignedSubj.length > 0) {
        setSubject(assignedSubj[0]);
      } else if (stu.subjects?.length) {
        setSubject(stu.subjects[0]);
      }
    }
  };

  const handleSelectGroup = (grpId: string) => {
    setSelectedGroupId(grpId);
    const grp = allGroups.find((g) => g.id === grpId);
    if (grp) {
      setStudentLevel(grp.level || '');
      if (grp.subjects?.length) {
        setSubject(grp.subjects[0]);
      }
    }
  };

  const handleStartTimeChange = (newStart: string) => {
    setStartTime(newStart);
    if (!editingSessionId && newStart) {
      setEndTime(addMinutesToTime(newStart, 90));
    }
  };

  const toggleDaySelection = (day: string) => {
    if (editingSessionId) {
      setSelectedDays([day]);
      return;
    }
    setSelectedDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day]
    );
  };

  const sortedSessions = useMemo(
    () => sortTutorSessions(liveTutor?.sessions || []),
    [liveTutor?.sessions]
  );

  const scheduleStats = useMemo(
    () => calculateScheduledWeeklyStats(sortedSessions),
    [sortedSessions]
  );

  const expectedQuotaSessions = useMemo(() => {
    if (!liveTutor) return 0;
    return calculateTutorWeeklySessions(liveTutor, safeStudents, customGroups);
  }, [liveTutor, safeStudents, customGroups]);

  const expectedQuotaHours = calculateWeeklyHours(expectedQuotaSessions);

  // Vérification des conflits horaires en direct
  const overlapConflicts = useMemo(() => {
    if (!liveTutor) return [];
    const conflicts: Array<{ day: string; session: TutoringSession }> = [];
    for (const day of selectedDays) {
      const clash = findScheduleOverlap(
        liveTutor.sessions || [],
        { dayOfWeek: day, startTime, endTime, status },
        editingSessionId || undefined
      );
      if (clash) {
        conflicts.push({ day, session: clash });
      }
    }
    return conflicts;
  }, [liveTutor, selectedDays, startTime, endTime, status, editingSessionId]);

  const currentSlotDuration = calculateSlotDurationHours(startTime, endTime);

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    (liveTutor?.subjects || []).forEach((s) => s && set.add(s));
    if (targetMode === 'student' && selectedStudentId && liveTutor) {
      const stu = safeStudents.find((s) => s.id === selectedStudentId);
      if (stu) {
        getTutorStudentAssignedSubjects(liveTutor, stu).forEach((s) => s && set.add(s));
        (stu.subjects || []).forEach((s) => s && set.add(s));
      }
    }
    if (targetMode === 'group' && selectedGroupId) {
      const grp = allGroups.find((g) => g.id === selectedGroupId);
      (grp?.subjects || []).forEach((s) => s && set.add(s));
    }
    if (set.size === 0) {
      ['Mathématiques', 'Physique-Chimie', 'SVT', 'Français', 'Anglais', 'Toutes matières'].forEach((s) =>
        set.add(s)
      );
    }
    return Array.from(set);
  }, [liveTutor, targetMode, selectedStudentId, selectedGroupId, safeStudents, allGroups]);

  if (!isOpen || !liveTutor) return null;

  const resetFormToCreate = () => {
    setEditingSessionId(null);
    setSelectedDays(['Lundi']);
    setNotes('');
  };

  const handleEditSlot = (slot: TutoringSession) => {
    setEditingSessionId(slot.id);
    if (slot.groupId || slot.groupName) {
      setTargetMode('group');
      setSelectedGroupId(slot.groupId || '');
    } else if (slot.studentId && safeStudents.some((s) => s.id === slot.studentId)) {
      setTargetMode('student');
      setSelectedStudentId(slot.studentId);
    } else {
      setTargetMode('custom');
      setCustomTargetName(slot.studentName || '');
    }
    setStudentLevel(slot.studentLevel || '');
    setSubject(slot.subject || '');
    setSelectedDays([slot.dayOfWeek || 'Lundi']);
    setStartTime(slot.startTime || '16:00');
    setEndTime(slot.endTime || '17:30');
    setLocation(slot.location || 'Centre CAS-MANI (Niamey 2000)');
    setStatus(slot.status || 'Planifiée');
    setNotes(slot.notes || '');
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveTutor) return;

    if (currentSlotDuration <= 0) {
      showToast("L'heure de fin doit être strictement postérieure à l'heure de début.", 'warning');
      return;
    }

    if (!subject.trim()) {
      showToast('Veuillez indiquer la matière enseignée pour ce créneau.', 'warning');
      return;
    }

    let resolvedStudentId = '';
    let resolvedStudentName = '';
    let resolvedGroupId: string | undefined;
    let resolvedGroupName: string | undefined;
    let resolvedLevel = studentLevel.trim();

    if (targetMode === 'student') {
      const stu = safeStudents.find((s) => s.id === selectedStudentId);
      if (!stu) {
        showToast('Veuillez sélectionner un élève.', 'warning');
        return;
      }
      resolvedStudentId = stu.id;
      resolvedStudentName = stu.fullName;
      resolvedLevel = resolvedLevel || stu.level;
    } else if (targetMode === 'group') {
      const grp = allGroups.find((g) => g.id === selectedGroupId);
      if (!grp) {
        showToast("Veuillez sélectionner un groupe d'encadrement.", 'warning');
        return;
      }
      resolvedStudentId = `GRP:${grp.id}`;
      resolvedStudentName = grp.name;
      resolvedGroupId = grp.id;
      resolvedGroupName = grp.name;
      resolvedLevel = resolvedLevel || grp.level;
    } else {
      if (!customTargetName.trim()) {
        showToast("Veuillez saisir le nom de l'élève ou l'intitulé de la séance.", 'warning');
        return;
      }
      resolvedStudentId = `CUSTOM-${Date.now()}`;
      resolvedStudentName = customTargetName.trim();
    }

    if (overlapConflicts.length > 0) {
      const first = overlapConflicts[0];
      showToast(
        `Conflit horaire le ${first.day} avec ${first.session.groupName || first.session.studentName} (${first.session.startTime} - ${first.session.endTime}).`,
        'warning'
      );
      return;
    }

    setIsSaving(true);
    try {
      const existing = [...(liveTutor.sessions || [])];
      let nextSessions: TutoringSession[];

      if (editingSessionId) {
        const targetDay = selectedDays[0] || 'Lundi';
        nextSessions = existing.map((s) =>
          s.id === editingSessionId
            ? {
                ...s,
                tutorId: liveTutor.id,
                tutorName: liveTutor.fullName,
                tutorAvatar: liveTutor.avatar,
                studentId: resolvedStudentId,
                studentName: resolvedStudentName,
                studentLevel: resolvedLevel,
                groupId: resolvedGroupId,
                groupName: resolvedGroupName,
                subject: subject.trim(),
                dayOfWeek: targetDay,
                startTime,
                endTime,
                durationHours: currentSlotDuration,
                location: location.trim() || 'Centre CAS-MANI',
                notes: notes.trim(),
                status,
              }
            : s
        );
      } else {
        const nowTs = Date.now();
        const newSlots: TutoringSession[] = selectedDays.map((day, idx) => ({
          id: `ses-${nowTs}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          tutorId: liveTutor.id,
          tutorName: liveTutor.fullName,
          tutorAvatar: liveTutor.avatar,
          studentId: resolvedStudentId,
          studentName: resolvedStudentName,
          studentLevel: resolvedLevel,
          groupId: resolvedGroupId,
          groupName: resolvedGroupName,
          subject: subject.trim(),
          dayOfWeek: day,
          startTime,
          endTime,
          durationHours: currentSlotDuration,
          location: location.trim() || 'Centre CAS-MANI',
          notes: notes.trim(),
          date: getCurrentFrenchDate(),
          status,
        }));
        nextSessions = [...existing, ...newSlots];
      }

      const sortedNext = sortTutorSessions(nextSessions);
      const nextStats = calculateScheduledWeeklyStats(sortedNext);

      await updateTutor(liveTutor.id, {
        sessions: sortedNext,
        totalHours: nextStats.totalHours,
      });

      showToast(
        editingSessionId
          ? 'Créneau modifié dans l’emploi du temps.'
          : `${selectedDays.length} créneau${selectedDays.length > 1 ? 'x' : ''} ajouté${
              selectedDays.length > 1 ? 's' : ''
            } à l’emploi du temps.`,
        'success'
      );
      resetFormToCreate();
    } catch (err) {
      console.error('Error saving tutor timetable slot:', err);
      showToast("Erreur lors de l'enregistrement de l'emploi du temps.", 'warning');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSlot = async (sessionId: string) => {
    if (!liveTutor) return;
    const nextSessions = (liveTutor.sessions || []).filter((s) => s.id !== sessionId);
    const nextStats = calculateScheduledWeeklyStats(nextSessions);
    try {
      await updateTutor(liveTutor.id, {
        sessions: nextSessions,
        totalHours: nextStats.totalHours,
      });
      if (editingSessionId === sessionId) {
        resetFormToCreate();
      }
      showToast('Créneau retiré de l’emploi du temps.', 'info');
    } catch {
      showToast('Impossible de supprimer ce créneau.', 'warning');
    }
  };

  const handleToggleSlotStatus = async (slot: TutoringSession) => {
    if (!liveTutor) return;
    const cycle: TutoringSession['status'][] = ['Planifiée', 'Effectuée', 'Annulée'];
    const currentIndex = cycle.indexOf(slot.status);
    const nextStatus = cycle[(currentIndex + 1) % cycle.length];

    const nextSessions = (liveTutor.sessions || []).map((s) =>
      s.id === slot.id ? { ...s, status: nextStatus } : s
    );
    const nextStats = calculateScheduledWeeklyStats(nextSessions);
    try {
      await updateTutor(liveTutor.id, {
        sessions: nextSessions,
        totalHours: nextStats.totalHours,
      });
    } catch {
      showToast('Erreur lors du changement de statut.', 'warning');
    }
  };

  const handleDownloadPDF = async () => {
    if (!liveTutor) return;
    try {
      showToast("Génération de l'emploi du temps en PDF...", 'info');
      await downloadTutorTimetablePDF(
        { ...liveTutor, sessions: sortedSessions },
        campus
      );
      showToast('Emploi du temps téléchargé en PDF avec succès.', 'success');
    } catch (err) {
      console.error('Error generating timetable PDF:', err);
      showToast('Erreur lors de la génération du PDF.', 'warning');
    }
  };

  const handleDownloadCSV = () => {
    if (!liveTutor) return;
    if (sortedSessions.length === 0) {
      showToast("Ajoutez au moins un créneau avant d'exporter en CSV.", 'warning');
      return;
    }
    try {
      downloadTutorTimetableCSV({ ...liveTutor, sessions: sortedSessions });
      showToast('Emploi du temps téléchargé en CSV avec succès.', 'success');
    } catch (err) {
      console.error('Error generating timetable CSV:', err);
      showToast('Erreur lors de la génération du fichier CSV.', 'warning');
    }
  };

  const getStatusBadgeClasses = (slotStatus: TutoringSession['status']) => {
    if (slotStatus === 'Effectuée') {
      return 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60';
    }
    if (slotStatus === 'Annulée') {
      return 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700/60 line-through opacity-70';
    }
    return 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700/60';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-6xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={
                liveTutor.avatar ||
                'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
              }
              alt={liveTutor.fullName}
              className="h-11 w-11 rounded-full object-cover ring-2 ring-indigo-500/30 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  Emploi du Temps — {liveTutor.fullName}
                </h2>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                  {liveTutor.matricule}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Matières : {(liveTutor.subjects || []).join(', ') || 'Polyvalent'} · Tél :{' '}
                {liveTutor.phone || '—'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleDownloadPDF}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Télécharger PDF</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCSV}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 shadow-xs transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Télécharger CSV</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
              title="Fermer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                  Créneaux Planifiés
                </span>
                <span className="text-lg font-mono font-bold text-slate-900 dark:text-white">
                  {scheduleStats.activeSlotsCount} séance{scheduleStats.activeSlotsCount > 1 ? 's' : ''} / sem.
                </span>
              </div>
              <div className="rounded-lg bg-indigo-500/10 p-2 text-indigo-600 dark:text-indigo-400">
                <Calendar className="h-4 w-4" />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                  Volume Horaire Emploi du Temps
                </span>
                <span className="text-lg font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {formatSessionHours(scheduleStats.totalHours)} / sem.
                </span>
              </div>
              <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
                <Clock className="h-4 w-4" />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                  Quota Affectations Attendu
                </span>
                <span className="text-lg font-mono font-bold text-slate-800 dark:text-slate-200">
                  {expectedQuotaSessions} séa. ({formatSessionHours(expectedQuotaHours)})
                </span>
              </div>
              <div className="rounded-lg bg-purple-500/10 p-2 text-purple-600 dark:text-purple-400">
                <Users className="h-4 w-4" />
              </div>
            </div>
          </div>

          {/* Form: Add / Edit Slot */}
          <form
            onSubmit={handleSaveSlot}
            className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                {editingSessionId ? <Edit className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                <span>
                  {editingSessionId
                    ? 'Modifier le créneau sélectionné'
                    : 'Ajouter un ou plusieurs créneaux hebdomadaires'}
                </span>
              </h3>

              {editingSessionId && (
                <button
                  type="button"
                  onClick={resetFormToCreate}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 cursor-pointer"
                >
                  Annuler la modification
                </button>
              )}
            </div>

            {/* Target Type Switcher */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4 space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                  Bénéficiaire du cours
                </label>
                <div className="grid grid-cols-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTargetMode('student')}
                    className={`py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                      targetMode === 'student'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    Élève
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode('group')}
                    className={`py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                      targetMode === 'group'
                        ? 'bg-purple-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    Groupe
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode('custom')}
                    className={`py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                      targetMode === 'custom'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    Libre
                  </button>
                </div>

                {targetMode === 'student' && (
                  <select
                    value={selectedStudentId}
                    onChange={(e) => handleSelectStudent(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">-- Sélectionner un élève --</option>
                    {tutorAssignedStudents.length > 0 && (
                      <optgroup label="Élèves affectés à cet encadreur">
                        {tutorAssignedStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({s.level})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {otherActiveStudents.length > 0 && (
                      <optgroup label="Autres élèves actifs">
                        {otherActiveStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({s.level})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                )}

                {targetMode === 'group' && (
                  <select
                    value={selectedGroupId}
                    onChange={(e) => handleSelectGroup(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">-- Sélectionner un groupe --</option>
                    {tutorAssignedGroups.length > 0 && (
                      <optgroup label="Groupes affectés à cet encadreur">
                        {tutorAssignedGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name} ({g.students?.length || 0} élève{g.students?.length > 1 ? 's' : ''})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {otherGroups.length > 0 && (
                      <optgroup label="Autres groupes du cabinet">
                        {otherGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name} ({g.level || 'Collectif'})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                )}

                {targetMode === 'custom' && (
                  <input
                    type="text"
                    placeholder="Nom de l'élève ou libellé de séance..."
                    value={customTargetName}
                    onChange={(e) => setCustomTargetName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                  />
                )}
              </div>

              {/* Subject & Level */}
              <div className="md:col-span-3 space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                  Matière & Niveau
                </label>
                <input
                  type="text"
                  list="tutor-schedule-subjects"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ex: Mathématiques"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                />
                <datalist id="tutor-schedule-subjects">
                  {availableSubjects.map((sub) => (
                    <option key={sub} value={sub} />
                  ))}
                </datalist>

                <input
                  type="text"
                  value={studentLevel}
                  onChange={(e) => setStudentLevel(e.target.value)}
                  placeholder="Niveau (ex: 3ème, Terminale D)"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {/* Time & Duration */}
              <div className="md:col-span-3 space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>Horaires</span>
                  <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                    {currentSlotDuration > 0 ? formatSessionHours(currentSlotDuration) : 'Horaire invalide'}
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-500 block mb-0.5">Début</span>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => handleStartTimeChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block mb-0.5">Fin</span>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TutoringSession['status'])}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="Planifiée">Statut : Planifiée</option>
                  <option value="Effectuée">Statut : Effectuée</option>
                  <option value="Annulée">Statut : Annulée</option>
                </select>
              </div>

              {/* Location & Notes */}
              <div className="md:col-span-2 space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                  Lieu & Note
                </label>
                <input
                  type="text"
                  list="tutor-schedule-locations"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Lieu..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                />
                <datalist id="tutor-schedule-locations">
                  {LOCATION_SUGGESTIONS.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Note optionnelle..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Day selector pills + Submit */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mr-1">
                  {editingSessionId ? 'Jour :' : 'Jours :'}
                </span>
                {DAYS_OF_WEEK.map((day) => {
                  const isSelected = selectedDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDaySelection(day)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={isSaving || overlapConflicts.length > 0 || currentSlotDuration <= 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer shrink-0"
              >
                {editingSessionId ? <CheckCircle2 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                <span>
                  {editingSessionId
                    ? 'Mettre à jour le créneau'
                    : `Ajouter à l'emploi du temps (${selectedDays.length})`}
                </span>
              </button>
            </div>

            {overlapConflicts.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <strong>Chevauchement horaire détecté :</strong>{' '}
                  {overlapConflicts
                    .map(
                      (c) =>
                        `${c.day} (${c.session.startTime}–${c.session.endTime} avec ${
                          c.session.groupName || c.session.studentName
                        })`
                    )
                    .join(' · ')}
                </div>
              </div>
            )}
          </form>

          {/* Timetable Display Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-indigo-600" />
              <span>Planning Hebdomadaire ({sortedSessions.length} créneau{sortedSessions.length > 1 ? 'x' : ''})</span>
            </h4>

            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Grille Lundi–Dimanche</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>Liste Détaillée</span>
              </button>
            </div>
          </div>

          {/* Grid View (Lundi -> Dimanche) */}
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
              {DAYS_OF_WEEK.map((day) => {
                const daySlots = sortedSessions.filter(
                  (s) => (s.dayOfWeek || '').toLowerCase() === day.toLowerCase()
                );

                return (
                  <div
                    key={day}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col min-h-[180px]"
                  >
                    <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-t-xl flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 dark:text-white">{day}</span>
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                        {daySlots.filter((s) => s.status !== 'Annulée').length}
                      </span>
                    </div>

                    <div className="p-2 space-y-2 flex-1">
                      {daySlots.length === 0 ? (
                        <div className="h-full flex items-center justify-center py-8 text-[11px] text-slate-400 italic text-center">
                          Libre
                        </div>
                      ) : (
                        daySlots.map((slot) => {
                          const isGroup = Boolean(slot.groupId || slot.groupName);
                          const dur =
                            typeof slot.durationHours === 'number' && slot.durationHours > 0
                              ? slot.durationHours
                              : calculateSlotDurationHours(slot.startTime, slot.endTime);

                          return (
                            <div
                              key={slot.id}
                              className={`rounded-lg border p-2 text-[11px] space-y-1 transition-all ${
                                slot.status === 'Annulée'
                                  ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 opacity-65'
                                  : isGroup
                                  ? 'border-purple-200 dark:border-purple-800/60 bg-white dark:bg-slate-800 shadow-2xs'
                                  : 'border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-800 shadow-2xs'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                                  {slot.startTime}–{slot.endTime}
                                </span>
                                <span className="text-[9px] font-mono text-slate-500">
                                  {formatSessionHours(dur)}
                                </span>
                              </div>

                              <div className="font-bold text-slate-900 dark:text-white leading-tight flex items-start gap-1">
                                {isGroup && <Layers className="h-3 w-3 text-purple-500 shrink-0 mt-0.5" />}
                                <span className="break-words">{slot.groupName || slot.studentName}</span>
                              </div>

                              <div className="text-[10px] text-slate-600 dark:text-slate-300 flex items-center gap-1">
                                <BookOpen className="h-2.5 w-2.5 text-slate-400 shrink-0" />
                                <span className="truncate">{slot.subject}</span>
                              </div>

                              {slot.location && (
                                <div className="text-[9px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                  <MapPin className="h-2.5 w-2.5 shrink-0" />
                                  <span className="truncate">{slot.location}</span>
                                </div>
                              )}

                              <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-700/60">
                                <button
                                  type="button"
                                  onClick={() => handleToggleSlotStatus(slot)}
                                  className={`px-1.5 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${getStatusBadgeClasses(
                                    slot.status
                                  )}`}
                                  title="Cliquer pour changer le statut"
                                >
                                  {slot.status}
                                </button>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleEditSlot(slot)}
                                    className="p-1 rounded hover:bg-indigo-50 dark:hover:bg-indigo-900/40 text-slate-500 hover:text-indigo-600 cursor-pointer"
                                    title="Modifier ce créneau"
                                  >
                                    <Edit className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSlot(slot.id)}
                                    className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-900/40 text-slate-500 hover:text-rose-600 cursor-pointer"
                                    title="Supprimer ce créneau"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Detailed List View */
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[10px] uppercase border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">Jour</th>
                    <th className="py-2.5 px-3">Horaire</th>
                    <th className="py-2.5 px-3">Durée</th>
                    <th className="py-2.5 px-3">Élève / Groupe</th>
                    <th className="py-2.5 px-3">Matière</th>
                    <th className="py-2.5 px-3">Lieu</th>
                    <th className="py-2.5 px-3">Statut</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700 bg-white dark:bg-slate-900">
                  {sortedSessions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400 italic">
                        Aucun créneau enregistré dans l'emploi du temps de {liveTutor.fullName}.
                      </td>
                    </tr>
                  ) : (
                    sortedSessions.map((slot) => {
                      const dur =
                        typeof slot.durationHours === 'number' && slot.durationHours > 0
                          ? slot.durationHours
                          : calculateSlotDurationHours(slot.startTime, slot.endTime);

                      return (
                        <tr key={slot.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                            {slot.dayOfWeek || 'Non défini'}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            {slot.startTime} - {slot.endTime}
                          </td>
                          <td className="py-2.5 px-3 font-mono">{formatSessionHours(dur)}</td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-slate-900 dark:text-white block">
                              {slot.groupName || slot.studentName}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {slot.groupName ? 'Groupe collectif' : slot.studentLevel || 'Individuel'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-medium">{slot.subject}</td>
                          <td className="py-2.5 px-3 text-slate-500">{slot.location || 'Centre CAS-MANI'}</td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => handleToggleSlotStatus(slot)}
                              className={`px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${getStatusBadgeClasses(
                                slot.status
                              )}`}
                            >
                              {slot.status}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleEditSlot(slot)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                                title="Modifier"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSlot(slot.id)}
                                className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                                title="Supprimer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
