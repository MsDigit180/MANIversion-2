import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  Search,
  UserCheck,
  Users,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Presentation,
  X,
  Trash2,
  Edit,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Formation, Tutor, TutoringSession } from '../../types';
import { formatISODateToFrench, formatSessionHours, getCurrentFrenchDate } from '../../utils/dateUtils';
import { extractTutoringGroups } from '../../utils/groupUtils';
import { getFrenchDayFromISO, getTodayISO, shiftISODate } from '../../utils/sessionSupervisionUtils';
import {
  DAYS_OF_WEEK,
  addMinutesToTime,
  calculateScheduledWeeklyStats,
  calculateSlotDurationHours,
  findScheduleOverlap,
  sortTutorSessions,
} from '../../utils/tutorScheduleUtils';
import {
  GeneralTimetableSlot,
  buildGeneralWeeklyTimetable,
  buildHourlyTimeRows,
  downloadGeneralWeeklyTimetableCSV,
  getOverlappingFormationsForWeek,
} from '../../utils/generalTimetableUtils';
import { downloadGeneralWeeklyTimetablePDF } from '../../utils/pdfExportUtils';
import { TutorScheduleModal } from '../modals/TutorScheduleModal';
import { FormationDetailModal } from '../modals/FormationDetailModal';
import { ConfirmDeleteModal } from '../modals/ConfirmDeleteModal';

type ViewMode = 'grid' | 'matrix' | 'list';
type TypeFilter = 'all' | 'group' | 'individual' | 'specific';

export const EmploiDuTempsTab: React.FC = () => {
  const {
    tutors,
    students,
    customGroups,
    sessionSupervisions,
    formations,
    updateTutor,
    recordSessionSupervision,
    setCurrentTab,
    showToast,
    campus,
    currentUser,
  } = useApp();

  const [selectedDateISO, setSelectedDateISO] = useState<string>(() => getTodayISO());
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [search, setSearch] = useState('');
  const [tutorFilter, setTutorFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Selected session detail modal
  const [selectedSlot, setSelectedSlot] = useState<GeneralTimetableSlot | null>(null);
  const [tutorForScheduleModal, setTutorForScheduleModal] = useState<Tutor | null>(null);
  const [selectedFormation, setSelectedFormation] = useState<Formation | null>(null);
  const [slotToDelete, setSlotToDelete] = useState<GeneralTimetableSlot | null>(null);
  const [isDeletingSlot, setIsDeletingSlot] = useState(false);

  // Quick Planifier une séance modal
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickTutorId, setQuickTutorId] = useState('');
  const [quickTargetMode, setQuickTargetMode] = useState<'student' | 'group' | 'custom'>('student');
  const [quickStudentId, setQuickStudentId] = useState('');
  const [quickGroupId, setQuickGroupId] = useState('');
  const [quickCustomName, setQuickCustomName] = useState('');
  const [quickLevel, setQuickLevel] = useState('');
  const [quickSubject, setQuickSubject] = useState('');
  const [quickScope, setQuickScope] = useState<'weekly' | 'specific'>('weekly');
  const [quickDayOfWeek, setQuickDayOfWeek] = useState<string>('Lundi');
  const [quickSpecificDateISO, setQuickSpecificDateISO] = useState<string>(() => getTodayISO());
  const [quickStartTime, setQuickStartTime] = useState('16:00');
  const [quickEndTime, setQuickEndTime] = useState('17:30');
  const [quickLocation, setQuickLocation] = useState('Centre CAS-MANI (Niamey 2000)');
  const [quickNotes, setQuickNotes] = useState('');
  const [quickError, setQuickError] = useState('');
  const [isSavingQuick, setIsSavingQuick] = useState(false);

  const safeTutors = tutors || [];
  const safeStudents = students || [];
  const safeSupervisions = sessionSupervisions || [];
  const safeFormations = formations || [];

  const allGroups = useMemo(
    () => extractTutoringGroups(safeStudents, safeTutors, customGroups),
    [safeStudents, safeTutors, customGroups]
  );

  const weeklySummary = useMemo(
    () =>
      buildGeneralWeeklyTimetable({
        tutors: safeTutors,
        sessionSupervisions: safeSupervisions,
        selectedDateISO,
      }),
    [safeTutors, safeSupervisions, selectedDateISO]
  );

  const overlappingFormations = useMemo(
    () =>
      getOverlappingFormationsForWeek(
        safeFormations,
        weeklySummary.weekStartISO,
        weeklySummary.weekEndISO
      ),
    [safeFormations, weeklySummary.weekStartISO, weeklySummary.weekEndISO]
  );

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    weeklySummary.allSlots.forEach((s) => {
      if (s.occurrence.slot.subject) set.add(s.occurrence.slot.subject);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [weeklySummary.allSlots]);

  const availableLocations = useMemo(() => {
    const set = new Set<string>();
    weeklySummary.allSlots.forEach((s) => {
      const loc = (s.occurrence.slot.location || 'Centre CAS-MANI').trim();
      if (loc) set.add(loc);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [weeklySummary.allSlots]);

  const filteredDays = useMemo(() => {
    const q = search.trim().toLowerCase();
    return weeklySummary.days.map((day) => {
      const filteredSlots = day.slots.filter((item) => {
        const { occurrence, isGroup, isSpecificDate, targetName } = item;
        const { tutor, slot } = occurrence;

        if (tutorFilter !== 'all' && tutor.id !== tutorFilter) return false;
        if (subjectFilter !== 'all' && slot.subject !== subjectFilter) return false;
        const loc = (slot.location || 'Centre CAS-MANI').trim();
        if (locationFilter !== 'all' && loc !== locationFilter) return false;

        if (typeFilter === 'group' && !isGroup) return false;
        if (typeFilter === 'individual' && isGroup) return false;
        if (typeFilter === 'specific' && !isSpecificDate) return false;

        if (!q) return true;
        return (
          (slot.subject || '').toLowerCase().includes(q) ||
          targetName.toLowerCase().includes(q) ||
          (tutor.fullName || '').toLowerCase().includes(q) ||
          (slot.studentLevel || '').toLowerCase().includes(q) ||
          loc.toLowerCase().includes(q)
        );
      });

      const dayHours = Number(
        filteredSlots.reduce((sum, s) => sum + (s.occurrence.durationHours || 0), 0).toFixed(2)
      );

      return {
        ...day,
        slots: filteredSlots,
        totalHours: dayHours,
      };
    });
  }, [
    weeklySummary.days,
    tutorFilter,
    subjectFilter,
    locationFilter,
    typeFilter,
    search,
  ]);

  const filteredAllSlots = useMemo(
    () => filteredDays.flatMap((d) => d.slots),
    [filteredDays]
  );

  const filteredTotals = useMemo(() => {
    const totalSessions = filteredAllSlots.length;
    const totalHours = Number(
      filteredAllSlots.reduce((sum, s) => sum + (s.occurrence.durationHours || 0), 0).toFixed(2)
    );
    const activeTutorsCount = new Set(filteredAllSlots.map((s) => s.occurrence.tutor.id)).size;
    const distinctTargetsCount = new Set(
      filteredAllSlots.map((s) =>
        s.isGroup
          ? `G:${s.occurrence.slot.groupId || s.targetName}`
          : `S:${s.occurrence.slot.studentId || s.targetName}`
      )
    ).size;
    const groupCount = filteredAllSlots.filter((s) => s.isGroup).length;
    const individualCount = totalSessions - groupCount;
    const doneCount = filteredAllSlots.filter(
      (s) => s.occurrence.supervision?.supervisionStatus === 'Fait'
    ).length;
    const toCatchUpCount = filteredAllSlots.filter(
      (s) => s.occurrence.supervision?.supervisionStatus === 'À rattraper'
    ).length;
    const conflictsCount = filteredAllSlots.filter((s) => s.hasTutorConflict).length;

    return {
      totalSessions,
      totalHours,
      activeTutorsCount,
      distinctTargetsCount,
      groupCount,
      individualCount,
      doneCount,
      toCatchUpCount,
      conflictsCount,
    };
  }, [filteredAllSlots]);

  const hourlyTimeRows = useMemo(
    () => buildHourlyTimeRows(filteredAllSlots),
    [filteredAllSlots]
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    tutorFilter !== 'all' ||
    subjectFilter !== 'all' ||
    locationFilter !== 'all' ||
    typeFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setTutorFilter('all');
    setSubjectFilter('all');
    setLocationFilter('all');
    setTypeFilter('all');
  };

  const handleOpenQuickAdd = (prefillDateISO?: string, prefillDay?: string) => {
    const defaultTutor =
      tutorFilter !== 'all'
        ? safeTutors.find((t) => t.id === tutorFilter) || safeTutors[0]
        : safeTutors[0];
    setQuickTutorId(defaultTutor?.id || '');
    setQuickTargetMode('student');
    setQuickStudentId('');
    setQuickGroupId('');
    setQuickCustomName('');
    setQuickLevel('');
    setQuickSubject(defaultTutor?.subjects?.[0] || '');
    setQuickScope(prefillDateISO ? 'specific' : 'weekly');
    setQuickDayOfWeek(prefillDay || getFrenchDayFromISO(selectedDateISO));
    setQuickSpecificDateISO(prefillDateISO || weeklySummary.weekStartISO);
    setQuickStartTime('16:00');
    setQuickEndTime('17:30');
    setQuickLocation(campus || 'Centre CAS-MANI (Niamey 2000)');
    setQuickNotes('');
    setQuickError('');
    setIsQuickAddOpen(true);
  };

  const handleSaveQuickSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickError('');

    const tutor = safeTutors.find((t) => t.id === quickTutorId);
    if (!tutor) {
      setQuickError('Veuillez sélectionner un encadreur.');
      return;
    }

    if (!quickSubject.trim()) {
      setQuickError('Veuillez renseigner la matière ou discipline.');
      return;
    }

    const duration = calculateSlotDurationHours(quickStartTime, quickEndTime);
    if (duration <= 0) {
      setQuickError("L'heure de fin doit être postérieure à l'heure de début.");
      return;
    }

    let resolvedStudentId = '';
    let resolvedStudentName = '';
    let resolvedGroupId: string | undefined;
    let resolvedGroupName: string | undefined;
    let resolvedLevel = quickLevel.trim();

    if (quickTargetMode === 'student') {
      const stu = safeStudents.find((s) => s.id === quickStudentId);
      if (!stu) {
        setQuickError('Veuillez sélectionner un élève.');
        return;
      }
      resolvedStudentId = stu.id;
      resolvedStudentName = stu.fullName;
      if (!resolvedLevel) resolvedLevel = stu.level;
    } else if (quickTargetMode === 'group') {
      const grp = allGroups.find((g) => g.id === quickGroupId);
      if (!grp) {
        setQuickError('Veuillez sélectionner un groupe.');
        return;
      }
      resolvedGroupId = grp.id;
      resolvedGroupName = grp.name;
      resolvedStudentId = grp.id;
      resolvedStudentName = grp.name;
      if (!resolvedLevel) resolvedLevel = grp.level || 'Groupe collectif';
    } else {
      if (!quickCustomName.trim()) {
        setQuickError("Veuillez saisir le nom de l'élève ou du groupe.");
        return;
      }
      resolvedStudentId = `custom-${Date.now()}`;
      resolvedStudentName = quickCustomName.trim();
    }

    const resolvedDay =
      quickScope === 'specific' ? getFrenchDayFromISO(quickSpecificDateISO) : quickDayOfWeek;

    const overlap = findScheduleOverlap(tutor.sessions || [], {
      dayOfWeek: resolvedDay,
      startTime: quickStartTime,
      endTime: quickEndTime,
      status: 'Planifiée',
      specificDateISO: quickScope === 'specific' ? quickSpecificDateISO : undefined,
    });

    if (overlap) {
      setQuickError(
        `Conflit horaire pour ${tutor.fullName} le ${resolvedDay} (${overlap.startTime}–${overlap.endTime} · ${overlap.subject}).`
      );
      return;
    }

    setIsSavingQuick(true);
    try {
      const newSlot: TutoringSession = {
        id: `ses-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tutorId: tutor.id,
        tutorName: tutor.fullName,
        tutorAvatar: tutor.avatar,
        studentId: resolvedStudentId,
        studentName: resolvedStudentName,
        studentLevel: resolvedLevel,
        groupId: resolvedGroupId,
        groupName: resolvedGroupName,
        subject: quickSubject.trim(),
        dayOfWeek: resolvedDay,
        startTime: quickStartTime,
        endTime: quickEndTime,
        durationHours: duration,
        location: quickLocation.trim() || 'Centre CAS-MANI',
        notes: quickNotes.trim(),
        date:
          quickScope === 'specific'
            ? formatISODateToFrench(quickSpecificDateISO)
            : getCurrentFrenchDate(),
        ...(quickScope === 'specific' ? { specificDateISO: quickSpecificDateISO } : {}),
        status: 'Planifiée',
      };

      const nextSessions = sortTutorSessions([...(tutor.sessions || []), newSlot]);
      const nextStats = calculateScheduledWeeklyStats(nextSessions);

      await updateTutor(tutor.id, {
        sessions: nextSessions,
        totalHours: nextStats.totalHours,
      });

      showToast(
        quickScope === 'specific'
          ? `Séance ponctuelle ajoutée le ${resolvedDay} ${formatISODateToFrench(quickSpecificDateISO)}.`
          : `Séance hebdomadaire ajoutée chaque ${resolvedDay} pour ${tutor.fullName}.`,
        'success'
      );
      setIsQuickAddOpen(false);
    } catch (err) {
      console.error('Erreur ajout séance:', err);
      setQuickError("Impossible d'enregistrer la séance.");
    } finally {
      setIsSavingQuick(false);
    }
  };

  const handleConfirmDeleteSlot = async () => {
    if (!slotToDelete) return;
    setIsDeletingSlot(true);
    try {
      const tutor = slotToDelete.occurrence.tutor;
      const nextSessions = (tutor.sessions || []).filter(
        (s) => s.id !== slotToDelete.occurrence.slot.id
      );
      const nextStats = calculateScheduledWeeklyStats(nextSessions);
      await updateTutor(tutor.id, {
        sessions: nextSessions,
        totalHours: nextStats.totalHours,
      });
      showToast('Séance retirée de l’emploi du temps.', 'info');
      setSlotToDelete(null);
      setSelectedSlot(null);
    } catch {
      showToast('Erreur lors de la suppression de la séance.', 'warning');
    } finally {
      setIsDeletingSlot(false);
    }
  };

  const handleExportCSV = () => {
    if (filteredTotals.totalSessions === 0) {
      showToast('Aucune séance à exporter pour cette semaine.', 'warning');
      return;
    }
    downloadGeneralWeeklyTimetableCSV(
      filteredDays,
      weeklySummary.isoWeek,
      weeklySummary.weekStartISO
    );
    showToast(`Emploi du temps Semaine ${weeklySummary.isoWeek} exporté en CSV.`, 'success');
  };

  const handleExportPDF = async () => {
    setIsGeneratingPdf(true);
    try {
      const filters: string[] = [];
      if (tutorFilter !== 'all') {
        const t = safeTutors.find((item) => item.id === tutorFilter);
        if (t) filters.push(`Encadreur : ${t.fullName}`);
      }
      if (subjectFilter !== 'all') filters.push(`Matière : ${subjectFilter}`);
      if (locationFilter !== 'all') filters.push(`Lieu : ${locationFilter}`);
      if (typeFilter !== 'all') {
        filters.push(
          typeFilter === 'group'
            ? 'Groupes collectifs'
            : typeFilter === 'individual'
            ? 'Individuels'
            : 'Ponctuels'
        );
      }

      await downloadGeneralWeeklyTimetablePDF({
        isoWeek: weeklySummary.isoWeek,
        weekStartFr: weeklySummary.weekStartFr,
        weekEndFr: weeklySummary.weekEndFr,
        days: filteredDays.map((d) => ({
          dayOfWeek: d.dayOfWeek,
          dateFr: d.dateFr,
          totalHours: d.totalHours,
          slots: d.slots.map((item) => {
            const sup = item.occurrence.supervision;
            const statusLabel = sup
              ? sup.supervisionStatus === 'À rattraper' && sup.catchUpStatus === 'Rattrapé'
                ? 'Rattrapé'
                : sup.supervisionStatus
              : 'Planifiée';
            return {
              startTime: item.occurrence.slot.startTime,
              endTime: item.occurrence.slot.endTime,
              durationHours: item.occurrence.durationHours,
              subject: item.occurrence.slot.subject,
              targetName: item.targetName,
              isGroup: item.isGroup,
              studentLevel: item.occurrence.slot.studentLevel,
              tutorName: item.occurrence.tutor.fullName,
              location: item.occurrence.slot.location,
              isSpecificDate: item.isSpecificDate,
              statusLabel,
            };
          }),
        })),
        totalSessions: filteredTotals.totalSessions,
        totalHours: filteredTotals.totalHours,
        activeTutorsCount: filteredTotals.activeTutorsCount,
        distinctTargetsCount: filteredTotals.distinctTargetsCount,
        campusName: campus,
        filterLabel: filters.length > 0 ? filters.join(' · ') : undefined,
        agentName: currentUser?.fullName,
      });

      showToast(`Emploi du temps Semaine ${weeklySummary.isoWeek} téléchargé en PDF.`, 'success');
    } catch (err) {
      console.error('Erreur génération PDF emploi du temps:', err);
      showToast('Erreur lors de la génération du PDF.', 'warning');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const getSlotAccentClass = (item: GeneralTimetableSlot) => {
    const supStatus = item.occurrence.supervision?.supervisionStatus;
    const isCatchUpDone =
      supStatus === 'À rattraper' && item.occurrence.supervision?.catchUpStatus === 'Rattrapé';

    if (item.hasTutorConflict) {
      return 'border-l-4 border-l-rose-500 border-rose-200 dark:border-rose-700/70 bg-rose-50/70 dark:bg-rose-950/25';
    }
    if (supStatus === 'À rattraper' && !isCatchUpDone) {
      return 'border-l-4 border-l-amber-500 border-amber-200 dark:border-amber-700/70 bg-amber-50/60 dark:bg-amber-950/20';
    }
    if (supStatus === 'Fait' || isCatchUpDone) {
      return 'border-l-4 border-l-emerald-500 border-emerald-200 dark:border-emerald-700/60 bg-emerald-50/50 dark:bg-emerald-950/20';
    }
    if (item.isGroup) {
      return 'border-l-4 border-l-purple-500 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90';
    }
    return 'border-l-4 border-l-indigo-500 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90';
  };

  return (
    <div className="space-y-6">
      {/* 1. Week Navigation & Action Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <CalendarRange className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                  Semaine {weeklySummary.isoWeek}
                </h2>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                  Du {weeklySummary.weekStartFr} au {weeklySummary.weekEndFr}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Vue consolidée de toutes les séances de cours de la semaine (encadrements individuels, groupes et séances ponctuelles).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-0.5">
              <button
                type="button"
                onClick={() => setSelectedDateISO(shiftISODate(selectedDateISO, -7))}
                title="Semaine précédente"
                className="flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Préc.</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateISO(getTodayISO())}
                className="flex h-8 items-center rounded-lg px-2.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cette semaine
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateISO(shiftISODate(selectedDateISO, 7))}
                title="Semaine suivante"
                className="flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span className="hidden sm:inline">Suiv.</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <input
              type="date"
              aria-label="Aller à la semaine de la date"
              value={selectedDateISO}
              onChange={(e) => e.target.value && setSelectedDateISO(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
            />

            <button
              type="button"
              onClick={() => handleOpenQuickAdd()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Planifier une séance</span>
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              disabled={isGeneratingPdf}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-rose-500" />
              <span>{isGeneratingPdf ? 'PDF...' : 'PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              <span>CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Weekly KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Séances de la semaine
            </span>
            <Clock className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {filteredTotals.totalSessions}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Volume : <strong className="text-slate-700 dark:text-slate-200">{formatSessionHours(filteredTotals.totalHours)}</strong>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Encadreurs mobilisés
            </span>
            <UserCheck className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">
            {filteredTotals.activeTutorsCount}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Sur {safeTutors.length} encadreur{safeTutors.length > 1 ? 's' : ''} actif{safeTutors.length > 1 ? 's' : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Élèves &amp; Groupes
            </span>
            <Users className="h-4 w-4 text-purple-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-purple-600 dark:text-purple-400 tabular-nums">
            {filteredTotals.distinctTargetsCount}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {filteredTotals.groupCount} groupe{filteredTotals.groupCount > 1 ? 's' : ''} · {filteredTotals.individualCount} individuel{filteredTotals.individualCount > 1 ? 's' : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Suivi de la semaine
            </span>
            {filteredTotals.conflictsCount > 0 ? (
              <AlertTriangle className="h-4 w-4 text-rose-500" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            )}
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {filteredTotals.doneCount}{' '}
            <span className="text-sm font-normal text-slate-400">/ {filteredTotals.totalSessions}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {filteredTotals.toCatchUpCount} à rattraper
            {filteredTotals.conflictsCount > 0 && (
              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                {' '}· {filteredTotals.conflictsCount} conflit{filteredTotals.conflictsCount > 1 ? 's' : ''}
              </span>
            )}
          </p>
        </div>
      </div>

      {/* 3. Filters & View Switcher */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-xs space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Rechercher matière, élève, groupe, encadreur, salle..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 pl-9 pr-3 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <select
              aria-label="Filtrer par encadreur"
              value={tutorFilter}
              onChange={(e) => setTutorFilter(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="all">Tous les encadreurs</option>
              {safeTutors.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrer par matière"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="all">Toutes les matières</option>
              {availableSubjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrer par lieu"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="all">Tous les lieux</option>
              {availableLocations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrer par format de séance"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="all">Tous les types</option>
              <option value="group">Groupes collectifs</option>
              <option value="individual">Encadrement individuel</option>
              <option value="specific">Séances ponctuelles (cette semaine)</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Réinitialiser</span>
              </button>
            )}
          </div>

          {/* Segmented View Mode Buttons */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-900/70 p-1 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Grille 7 Jours</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                viewMode === 'matrix'
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Matrice Horaire</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Liste</span>
            </button>
          </div>
        </div>

        {/* Clean Unboxed Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/70 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-indigo-500" />
              <span>Individuel</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-purple-500" />
              <span>Groupe collectif</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              <span>Séance effectuée</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
              <span>À rattraper</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
              <span>Conflit encadreur</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setCurrentTab('supervision')}
            className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
          >
            Ouvrir la Supervision des Séances →
          </button>
        </div>
      </div>

      {/* 4. Overlapping Formations & Scheduled Catch-ups for this week (if any) */}
      {(overlappingFormations.length > 0 || weeklySummary.catchUpEventsInWeek.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {overlappingFormations.length > 0 && (
            <div className="rounded-2xl border border-cyan-200 dark:border-cyan-800/60 bg-cyan-50/40 dark:bg-cyan-950/20 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <Presentation className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                  <span>Formations prévues cette semaine ({overlappingFormations.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentTab('formations')}
                  className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:underline cursor-pointer"
                >
                  Catalogue
                </button>
              </div>
              <div className="divide-y divide-cyan-200/60 dark:divide-cyan-800/40">
                {overlappingFormations.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFormation(f)}
                    className="w-full py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:opacity-80 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {f.code} · {f.title}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {formatISODateToFrench(f.startDate)} → {formatISODateToFrench(f.endDate)} ·{' '}
                        {f.scheduleText || f.format} · {f.instructorName}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 shrink-0">
                      {f.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {weeklySummary.catchUpEventsInWeek.length > 0 && (
            <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <CalendarDays className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>
                    Rattrapages sur cette semaine ({weeklySummary.catchUpEventsInWeek.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentTab('supervision')}
                  className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  Supervision
                </button>
              </div>
              <div className="divide-y divide-amber-200/60 dark:divide-amber-800/40">
                {weeklySummary.catchUpEventsInWeek.map((rec) => (
                  <div
                    key={rec.id}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {rec.subject} · {rec.groupName || rec.studentName}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        Rattrapé le {formatISODateToFrench(rec.catchUpDate || '')} · {rec.tutorName}
                        {rec.catchUpNotes ? ` · ${rec.catchUpNotes}` : ''}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {rec.catchUpStatus || 'Rattrapé'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Main Timetable Content */}
      {filteredTotals.totalSessions === 0 && safeTutors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/60 p-12 text-center space-y-3">
          <CalendarRange className="h-10 w-10 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            Aucun encadreur ni séance enregistrée
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Ajoutez vos encadreurs puis planifiez leurs créneaux pour afficher l&apos;emploi du temps général par semaine.
          </p>
          <button
            type="button"
            onClick={() => setCurrentTab('encadreurs')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>Gérer les Encadreurs</span>
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        /* VIEW 1: 7-DAY WEEKLY GRID */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {filteredDays.map((day) => (
            <div
              key={day.dateISO}
              className={`flex flex-col rounded-2xl border transition-colors ${
                day.isToday
                  ? 'border-indigo-400 dark:border-indigo-500 bg-indigo-50/25 dark:bg-indigo-950/15 shadow-sm'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90'
              }`}
            >
              {/* Day Column Header */}
              <div
                className={`px-3 py-2.5 border-b flex items-center justify-between gap-2 ${
                  day.isToday
                    ? 'border-indigo-200 dark:border-indigo-700/60 bg-indigo-50/70 dark:bg-indigo-950/40 rounded-t-2xl'
                    : 'border-slate-100 dark:border-slate-700/80'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {day.dayOfWeek}
                    </span>
                    {day.isToday && (
                      <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                        · Aujourd&apos;hui
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {day.dateFr}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400">
                    {day.slots.length} ({formatSessionHours(day.totalHours)})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenQuickAdd(day.dateISO, day.dayOfWeek)}
                    title={`Planifier une séance le ${day.dayOfWeek} ${day.dateFr}`}
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Day Slots List */}
              <div className="p-2.5 space-y-2 flex-1 min-h-[160px]">
                {day.slots.length === 0 ? (
                  <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center px-2 text-[11px] text-slate-400">
                    <span>Aucune séance</span>
                  </div>
                ) : (
                  day.slots.map((item) => {
                    const { occurrence, isGroup, isSpecificDate, targetName } = item;
                    const { slot, tutor, supervision } = occurrence;
                    const supStatus = supervision?.supervisionStatus;

                    return (
                      <button
                        key={`${occurrence.supervisionId}-${slot.id}`}
                        type="button"
                        onClick={() => setSelectedSlot(item)}
                        className={`w-full text-left rounded-xl border p-2.5 transition-all hover:shadow-sm cursor-pointer ${getSlotAccentClass(
                          item
                        )}`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                          <span>
                            {slot.startTime}–{slot.endTime}
                          </span>
                          <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                            {formatSessionHours(occurrence.durationHours)}
                          </span>
                        </div>

                        <div className="mt-1 text-xs font-bold text-slate-900 dark:text-white truncate">
                          {slot.subject}
                        </div>

                        <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate">
                          {isGroup ? (
                            <Layers className="h-3 w-3 text-purple-500 shrink-0" />
                          ) : (
                            <Users className="h-3 w-3 text-indigo-500 shrink-0" />
                          )}
                          <span className="truncate">{targetName}</span>
                        </div>

                        <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-700/60 space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                          <div className="truncate font-medium text-slate-700 dark:text-slate-300">
                            {tutor.fullName}
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-0.5 truncate">
                              <MapPin className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{slot.location || 'Centre'}</span>
                            </span>
                            {isSpecificDate && (
                              <span className="font-semibold text-cyan-600 dark:text-cyan-400 shrink-0">
                                Ponctuel
                              </span>
                            )}
                          </div>
                          {(supStatus || item.hasTutorConflict) && (
                            <div
                              className={`font-semibold ${
                                item.hasTutorConflict
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : supStatus === 'Fait'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {item.hasTutorConflict
                                ? 'Conflit horaire détecté'
                                : supStatus === 'À rattraper' && supervision?.catchUpStatus === 'Rattrapé'
                                ? 'Rattrapé'
                                : supStatus}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      ) : viewMode === 'matrix' ? (
        /* VIEW 2: HOURLY TIME MATRIX (HOURS × 7 DAYS) */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60">
                <th className="w-20 px-3 py-3 text-left font-bold text-slate-600 dark:text-slate-300 border-r border-slate-200 dark:border-slate-700">
                  Heure
                </th>
                {filteredDays.map((day) => (
                  <th
                    key={day.dateISO}
                    className={`px-2.5 py-2.5 text-left font-bold border-r last:border-r-0 border-slate-200 dark:border-slate-700 ${
                      day.isToday
                        ? 'bg-indigo-50/80 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span>{day.dayOfWeek}</span>
                      <span className="font-mono text-[10px] font-normal text-slate-500">
                        {day.slots.length}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono font-normal text-slate-500 dark:text-slate-400">
                      {day.dateFr}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
              {hourlyTimeRows.map((row) => (
                <tr key={row.hour} className="align-top">
                  <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30">
                    {row.label}
                  </td>
                  {filteredDays.map((day) => {
                    const hourSlots = day.slots.filter(
                      (s) => Math.floor(s.startMinutes / 60) === row.hour
                    );
                    return (
                      <td
                        key={`${day.dateISO}-${row.hour}`}
                        className={`p-1.5 border-r last:border-r-0 border-slate-100 dark:border-slate-700/60 min-w-[130px] ${
                          day.isToday ? 'bg-indigo-50/20 dark:bg-indigo-950/10' : ''
                        }`}
                      >
                        <div className="space-y-1.5">
                          {hourSlots.map((item) => (
                            <button
                              key={`${item.occurrence.supervisionId}-${item.occurrence.slot.id}`}
                              type="button"
                              onClick={() => setSelectedSlot(item)}
                              className={`w-full text-left rounded-lg border p-2 transition-all hover:shadow-xs cursor-pointer ${getSlotAccentClass(
                                item
                              )}`}
                            >
                              <div className="font-mono text-[10px] font-bold text-slate-700 dark:text-slate-200">
                                {item.occurrence.slot.startTime}–{item.occurrence.slot.endTime}
                              </div>
                              <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                                {item.occurrence.slot.subject}
                              </div>
                              <div className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
                                {item.targetName}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {item.occurrence.tutor.fullName}
                              </div>
                            </button>
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* VIEW 3: CHRONOLOGICAL LIST BY DAY */
        <div className="space-y-4">
          {filteredTotals.totalSessions === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-8 text-center text-xs text-slate-500">
              Aucune séance ne correspond aux filtres sélectionnés pour cette semaine.
            </div>
          ) : (
            filteredDays
              .filter((d) => d.slots.length > 0)
              .map((day) => (
                <div
                  key={day.dateISO}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden shadow-xs"
                >
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {day.dayOfWeek} {day.dateFr}
                      </span>
                      {day.isToday && (
                        <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                          · Aujourd&apos;hui
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {day.slots.length} séance{day.slots.length > 1 ? 's' : ''} ·{' '}
                      {formatSessionHours(day.totalHours)}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
                    {day.slots.map((item) => {
                      const { occurrence, isGroup, isSpecificDate, targetName } = item;
                      const { slot, tutor, supervision } = occurrence;
                      const supStatus = supervision?.supervisionStatus;
                      return (
                        <div
                          key={`${occurrence.supervisionId}-${slot.id}`}
                          onClick={() => setSelectedSlot(item)}
                          className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-750/60 cursor-pointer transition-colors"
                        >
                          <div className="flex flex-wrap items-center gap-3 min-w-0">
                            <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 w-28 shrink-0">
                              {slot.startTime} – {slot.endTime}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white">
                                {slot.subject}{' '}
                                <span className="font-normal text-slate-500 dark:text-slate-400">
                                  ({formatSessionHours(occurrence.durationHours)})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                {targetName}
                                {slot.studentLevel ? ` (${slot.studentLevel})` : ''} ·{' '}
                                <span className="font-medium">{tutor.fullName}</span> ·{' '}
                                {slot.location || 'Centre CAS-MANI'}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 text-[11px] shrink-0">
                            <span>{isGroup ? 'Groupe' : 'Individuel'}</span>
                            {isSpecificDate && (
                              <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                                Ponctuel
                              </span>
                            )}
                            {item.hasTutorConflict && (
                              <span className="font-bold text-rose-600 dark:text-rose-400">
                                Conflit horaire
                              </span>
                            )}
                            <span
                              className={`font-semibold ${
                                supStatus === 'Fait'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : supStatus === 'À rattraper'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {supStatus || 'Planifiée'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
          )}
        </div>
      )}

      {/* Session Detail Modal */}
      {selectedSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {selectedSlot.occurrence.slot.subject}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedSlot.occurrence.dayOfWeek} {selectedSlot.occurrence.dateFr} ·{' '}
                  {selectedSlot.occurrence.slot.startTime} – {selectedSlot.occurrence.slot.endTime} (
                  {formatSessionHours(selectedSlot.occurrence.durationHours)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Élève / Groupe :</span>
                <span className="font-semibold text-right">
                  {selectedSlot.targetName}
                  {selectedSlot.occurrence.slot.studentLevel
                    ? ` (${selectedSlot.occurrence.slot.studentLevel})`
                    : ''}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Encadreur :</span>
                <span className="font-semibold text-right">
                  {selectedSlot.occurrence.tutor.fullName}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Lieu / Modalité :</span>
                <span className="text-right">
                  {selectedSlot.occurrence.slot.location || 'Centre CAS-MANI'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Fréquence :</span>
                <span className="text-right">
                  {selectedSlot.isSpecificDate
                    ? `Ponctuelle (${selectedSlot.occurrence.dateFr})`
                    : `Hebdomadaire (chaque ${selectedSlot.occurrence.dayOfWeek})`}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Suivi cette semaine :</span>
                <span className="font-semibold text-right">
                  {selectedSlot.occurrence.supervision
                    ? selectedSlot.occurrence.supervision.supervisionStatus === 'À rattraper' &&
                      selectedSlot.occurrence.supervision.catchUpStatus === 'Rattrapé'
                      ? 'Rattrapé'
                      : selectedSlot.occurrence.supervision.supervisionStatus
                    : 'Non contrôlée'}
                </span>
              </div>
              {selectedSlot.occurrence.slot.notes && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 block mb-0.5">Observations :</span>
                  <p className="text-slate-700 dark:text-slate-300">
                    {selectedSlot.occurrence.slot.notes}
                  </p>
                </div>
              )}
              {selectedSlot.hasTutorConflict && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-700/60 bg-rose-50 dark:bg-rose-950/30 p-2.5 text-rose-700 dark:text-rose-300 font-medium">
                  Attention : cet encadreur a un autre créneau qui se chevauche le même jour.
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await recordSessionSupervision({
                      dateISO: selectedSlot.occurrence.dateISO,
                      tutor: selectedSlot.occurrence.tutor,
                      slot: selectedSlot.occurrence.slot,
                      supervisionStatus: 'Fait',
                    });
                    setSelectedSlot(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Marquer Fait</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await recordSessionSupervision({
                      dateISO: selectedSlot.occurrence.dateISO,
                      tutor: selectedSlot.occurrence.tutor,
                      slot: selectedSlot.occurrence.slot,
                      supervisionStatus: 'À rattraper',
                    });
                    setSelectedSlot(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>À rattraper</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const tutor = selectedSlot.occurrence.tutor;
                    setSelectedSlot(null);
                    setTutorForScheduleModal(tutor);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Edit className="h-3.5 w-3.5" />
                  <span>Emploi du temps</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSlotToDelete(selectedSlot)}
                  title="Supprimer ce créneau"
                  className="inline-flex items-center justify-center rounded-xl border border-rose-200 dark:border-rose-800/60 p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Planifier une séance Modal */}
      {isQuickAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-indigo-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Planifier une Séance de Cours
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickAddOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickSession} className="mt-4 space-y-3 text-xs">
              {quickError && (
                <div className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-rose-700 dark:text-rose-300 font-medium">
                  {quickError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Encadreur *
                  </label>
                  <select
                    value={quickTutorId}
                    onChange={(e) => {
                      setQuickTutorId(e.target.value);
                      const t = safeTutors.find((item) => item.id === e.target.value);
                      if (t && !quickSubject && t.subjects?.[0]) {
                        setQuickSubject(t.subjects[0]);
                      }
                    }}
                    className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-slate-900 dark:text-white"
                    required
                  >
                    <option value="">Sélectionner un encadreur...</option>
                    {safeTutors.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} ({t.matricule})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Matière / Discipline *
                  </label>
                  <input
                    type="text"
                    value={quickSubject}
                    onChange={(e) => setQuickSubject(e.target.value)}
                    placeholder="Ex: Mathématiques, Physique..."
                    className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              {/* Target mode */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Bénéficiaire *
                </label>
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-2">
                  <button
                    type="button"
                    onClick={() => setQuickTargetMode('student')}
                    className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
                      quickTargetMode === 'student'
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Élève
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickTargetMode('group')}
                    className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
                      quickTargetMode === 'group'
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Groupe collectif
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickTargetMode('custom')}
                    className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
                      quickTargetMode === 'custom'
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Libre
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {quickTargetMode === 'student' ? (
                    <select
                      value={quickStudentId}
                      onChange={(e) => {
                        setQuickStudentId(e.target.value);
                        const stu = safeStudents.find((s) => s.id === e.target.value);
                        if (stu) setQuickLevel(stu.level);
                      }}
                      className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-slate-900 dark:text-white"
                    >
                      <option value="">Choisir un élève...</option>
                      {safeStudents
                        .filter((s) => s.tutoringStatus === 'Actif')
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({s.level})
                          </option>
                        ))}
                    </select>
                  ) : quickTargetMode === 'group' ? (
                    <select
                      value={quickGroupId}
                      onChange={(e) => {
                        setQuickGroupId(e.target.value);
                        const g = allGroups.find((grp) => grp.id === e.target.value);
                        if (g?.level) setQuickLevel(g.level);
                      }}
                      className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-slate-900 dark:text-white"
                    >
                      <option value="">Choisir un groupe...</option>
                      {allGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} ({g.students.length} élève{g.students.length > 1 ? 's' : ''})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={quickCustomName}
                      onChange={(e) => setQuickCustomName(e.target.value)}
                      placeholder="Nom de l'élève ou du groupe..."
                      className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-white"
                    />
                  )}

                  <input
                    type="text"
                    value={quickLevel}
                    onChange={(e) => setQuickLevel(e.target.value)}
                    placeholder="Niveau (ex: Terminale D, 3ème...)"
                    className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Frequency: Weekly recurring OR Specific Week Date */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Fréquence de la séance *
                </label>
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-2">
                  <button
                    type="button"
                    onClick={() => setQuickScope('weekly')}
                    className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
                      quickScope === 'weekly'
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Récurrente (chaque semaine)
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickScope('specific')}
                    className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
                      quickScope === 'specific'
                        ? 'bg-white dark:bg-slate-700 text-cyan-600 dark:text-cyan-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Ponctuelle (date précise)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {quickScope === 'weekly' ? (
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Jour</label>
                      <select
                        value={quickDayOfWeek}
                        onChange={(e) => setQuickDayOfWeek(e.target.value)}
                        className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-slate-900 dark:text-white"
                      >
                        {DAYS_OF_WEEK.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Date précise ({getFrenchDayFromISO(quickSpecificDateISO)})
                      </label>
                      <input
                        type="date"
                        value={quickSpecificDateISO}
                        onChange={(e) => setQuickSpecificDateISO(e.target.value)}
                        className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-slate-900 dark:text-white"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Début</label>
                    <input
                      type="time"
                      value={quickStartTime}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQuickStartTime(val);
                        setQuickEndTime(addMinutesToTime(val, 90));
                      }}
                      className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-slate-900 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Fin</label>
                    <input
                      type="time"
                      value={quickEndTime}
                      onChange={(e) => setQuickEndTime(e.target.value)}
                      className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Lieu / Salle
                  </label>
                  <input
                    type="text"
                    value={quickLocation}
                    onChange={(e) => setQuickLocation(e.target.value)}
                    placeholder="Centre CAS-MANI, À domicile, Salle A..."
                    className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Notes (optionnel)
                  </label>
                  <input
                    type="text"
                    value={quickNotes}
                    onChange={(e) => setQuickNotes(e.target.value)}
                    placeholder="Précisions sur la séance..."
                    className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                {quickTutorId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const t = safeTutors.find((item) => item.id === quickTutorId);
                      if (t) {
                        setIsQuickAddOpen(false);
                        setTutorForScheduleModal(t);
                      }
                    }}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Ouvrir grille complète de cet encadreur →
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsQuickAddOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingQuick}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow cursor-pointer disabled:opacity-50"
                  >
                    {isSavingQuick ? 'Enregistrement...' : 'Enregistrer la séance'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tutor Full Schedule Modal */}
      <TutorScheduleModal
        isOpen={Boolean(tutorForScheduleModal)}
        onClose={() => setTutorForScheduleModal(null)}
        tutor={tutorForScheduleModal}
      />

      {/* Formation Detail Modal */}
      <FormationDetailModal
        formation={selectedFormation}
        onClose={() => setSelectedFormation(null)}
      />

      {/* Confirm Delete Session Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(slotToDelete)}
        title="Supprimer ce créneau de cours"
        message={
          slotToDelete
            ? `Voulez-vous retirer la séance de ${slotToDelete.occurrence.slot.subject} (${slotToDelete.targetName}, ${slotToDelete.occurrence.dayOfWeek} ${slotToDelete.occurrence.slot.startTime}–${slotToDelete.occurrence.slot.endTime}) de l'emploi du temps de ${slotToDelete.occurrence.tutor.fullName} ?`
            : ''
        }
        onConfirm={handleConfirmDeleteSlot}
        onClose={() => setSlotToDelete(null)}
        isDeleting={isDeletingSlot}
      />
    </div>
  );
};
