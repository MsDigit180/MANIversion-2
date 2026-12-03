import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  BookOpenCheck,
  User,
  Calendar,
  Award,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Sparkles,
  Target,
  PhoneCall,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  HomeworkCompletion,
  MasteryLevel,
  ParticipationLevel,
  PedagogicalFollowUpType,
} from '../../types';
import {
  FOLLOW_UP_TYPES,
  HOMEWORK_COMPLETIONS,
  MASTERY_LEVELS,
  PARTICIPATION_LEVELS,
  getCurrentPedagogicalPeriodOptions,
} from '../../utils/pedagogicalUtils';
import { getTodayISO } from '../../utils/sessionSupervisionUtils';
import { getStudentPedagogicalCoverage, isPrimaryStudent } from '../../utils/tutorAssignmentValidation';

export const PedagogicalFollowUpModal: React.FC = () => {
  const {
    isFollowUpModalOpen,
    setIsFollowUpModalOpen,
    editingFollowUp,
    setEditingFollowUp,
    followUpTargetStudent,
    setFollowUpTargetStudent,
    students,
    tutors,
    addPedagogicalFollowUp,
    updatePedagogicalFollowUp,
    showToast,
  } = useApp();

  const periodOptions = useMemo(() => getCurrentPedagogicalPeriodOptions(), []);

  const [studentId, setStudentId] = useState('');
  const [subject, setSubject] = useState('');
  const [tutorId, setTutorId] = useState('');
  const [periodLabel, setPeriodLabel] = useState(periodOptions[0] || 'Suivi Continu');
  const [dateISO, setDateISO] = useState(getTodayISO());
  const [followUpType, setFollowUpType] = useState<PedagogicalFollowUpType>('Évaluation');
  const [scoreInput, setScoreInput] = useState('');
  const [masteryLevel, setMasteryLevel] = useState<MasteryLevel>("En cours d'acquisition");
  const [participationLevel, setParticipationLevel] = useState<ParticipationLevel | ''>('Active');
  const [homeworkCompletion, setHomeworkCompletion] = useState<HomeworkCompletion | ''>('Régulier');
  const [parentNotified, setParentNotified] = useState(false);
  const [parentFeedbackDate, setParentFeedbackDate] = useState(getTodayISO());
  const [observations, setObservations] = useState('');
  const [strengths, setStrengths] = useState('');
  const [areasToImprove, setAreasToImprove] = useState('');
  const [actionPlan, setActionPlan] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const safeStudents = students || [];
  const safeTutors = tutors || [];

  const activeStudents = useMemo(
    () =>
      [...safeStudents].sort((a, b) => {
        if (a.tutoringStatus === 'Actif' && b.tutoringStatus !== 'Actif') return -1;
        if (a.tutoringStatus !== 'Actif' && b.tutoringStatus === 'Actif') return 1;
        return (a.fullName || '').localeCompare(b.fullName || '');
      }),
    [safeStudents]
  );

  const selectedStudent = useMemo(
    () => safeStudents.find((s) => s.id === studentId) || null,
    [safeStudents, studentId]
  );

  const subjectOptions = useMemo(() => {
    const base = new Set<string>(selectedStudent?.subjects || []);
    base.add('Bilan Général');
    base.add('Toutes matières');
    base.add('Méthodologie & Organisation');
    if (subject && !base.has(subject)) base.add(subject);
    return Array.from(base);
  }, [selectedStudent, subject]);

  const studentCoverage = useMemo(
    () => (selectedStudent ? getStudentPedagogicalCoverage(selectedStudent, safeTutors) : []),
    [selectedStudent, safeTutors]
  );

  // Initialize form on open
  useEffect(() => {
    if (!isFollowUpModalOpen) return;

    if (editingFollowUp) {
      setStudentId(editingFollowUp.studentId);
      setSubject(editingFollowUp.subject || 'Bilan Général');
      setTutorId(editingFollowUp.tutorId || '');
      setPeriodLabel(editingFollowUp.periodLabel || periodOptions[0] || 'Suivi Continu');
      setDateISO(editingFollowUp.dateISO || getTodayISO());
      setFollowUpType(editingFollowUp.followUpType || 'Évaluation');
      setScoreInput(
        typeof editingFollowUp.score === 'number' ? String(editingFollowUp.score) : ''
      );
      setMasteryLevel(editingFollowUp.masteryLevel || "En cours d'acquisition");
      setParticipationLevel(editingFollowUp.participationLevel || '');
      setHomeworkCompletion(editingFollowUp.homeworkCompletion || '');
      setParentNotified(Boolean(editingFollowUp.parentNotified));
      setParentFeedbackDate(editingFollowUp.parentFeedbackDate || getTodayISO());
      setObservations(editingFollowUp.observations || '');
      setStrengths(editingFollowUp.strengths || '');
      setAreasToImprove(editingFollowUp.areasToImprove || '');
      setActionPlan(editingFollowUp.actionPlan || '');
      return;
    }

    const initialStudent = followUpTargetStudent || activeStudents[0] || null;
    const defaultSubject =
      initialStudent?.subjects && initialStudent.subjects.length > 0
        ? initialStudent.subjects[0]
        : 'Bilan Général';

    setStudentId(initialStudent?.id || '');
    setSubject(defaultSubject);

    if (initialStudent) {
      const cov = getStudentPedagogicalCoverage(initialStudent, safeTutors);
      const matchCov = cov.find(
        (c) => c.subject.toLowerCase() === defaultSubject.toLowerCase() && c.tutor?.id
      ) || (isPrimaryStudent(initialStudent) ? cov[0] : undefined);
      setTutorId(matchCov?.tutor?.id || '');
    } else {
      setTutorId('');
    }

    setPeriodLabel(periodOptions[0] || 'Suivi Continu');
    setDateISO(getTodayISO());
    setFollowUpType('Évaluation');
    setScoreInput('');
    setMasteryLevel("En cours d'acquisition");
    setParticipationLevel('Active');
    setHomeworkCompletion('Régulier');
    setParentNotified(false);
    setParentFeedbackDate(getTodayISO());
    setObservations('');
    setStrengths('');
    setAreasToImprove('');
    setActionPlan('');
  }, [isFollowUpModalOpen, editingFollowUp, followUpTargetStudent]);

  // Auto-suggest assigned tutor when student or subject changes (for new entries)
  const handleStudentChange = (nextId: string) => {
    setStudentId(nextId);
    const stu = safeStudents.find((s) => s.id === nextId);
    if (!stu) return;
    const nextSubject =
      stu.subjects && stu.subjects.length > 0 ? stu.subjects[0] : 'Bilan Général';
    setSubject(nextSubject);
    const cov = getStudentPedagogicalCoverage(stu, safeTutors);
    const matched = cov.find(
      (c) => c.subject.toLowerCase() === nextSubject.toLowerCase() && c.tutor?.id
    ) || (isPrimaryStudent(stu) ? cov[0] : undefined);
    setTutorId(matched?.tutor?.id || '');
  };

  const handleSubjectChange = (nextSubject: string) => {
    setSubject(nextSubject);
    if (!selectedStudent) return;
    const matched = studentCoverage.find(
      (c) => c.subject.toLowerCase() === nextSubject.toLowerCase() && c.tutor?.id
    ) || (isPrimaryStudent(selectedStudent) ? studentCoverage[0] : undefined);
    if (matched?.tutor?.id) {
      setTutorId(matched.tutor.id);
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setIsFollowUpModalOpen(false);
    setEditingFollowUp(null);
    setFollowUpTargetStudent(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) {
      showToast('Veuillez sélectionner un élève.', 'warning');
      return;
    }
    if (!observations.trim()) {
      showToast('Veuillez saisir une observation pédagogique.', 'warning');
      return;
    }

    let parsedScore: number | undefined;
    if (scoreInput.trim() !== '') {
      const n = Number(scoreInput.replace(',', '.'));
      if (Number.isNaN(n) || n < 0 || n > 20) {
        showToast('La note doit être comprise entre 0 et 20.', 'warning');
        return;
      }
      parsedScore = Math.round(n * 100) / 100;
    }

    const selectedTutor = safeTutors.find((t) => t.id === tutorId);

    setIsSubmitting(true);
    try {
      if (editingFollowUp) {
        await updatePedagogicalFollowUp(editingFollowUp.id, {
          studentId,
          studentName: selectedStudent?.fullName || editingFollowUp.studentName,
          studentMatricule: selectedStudent?.matricule || editingFollowUp.studentMatricule,
          studentLevel: selectedStudent?.level || editingFollowUp.studentLevel,
          studentStream: selectedStudent?.stream
            ? String(selectedStudent.stream)
            : editingFollowUp.studentStream,
          tutorId: selectedTutor?.id || undefined,
          tutorName: selectedTutor?.fullName || undefined,
          subject: subject.trim() || 'Bilan Général',
          periodLabel: periodLabel.trim() || 'Suivi Continu',
          dateISO,
          followUpType,
          score: parsedScore,
          maxScore: parsedScore !== undefined ? 20 : undefined,
          masteryLevel,
          participationLevel: participationLevel || undefined,
          homeworkCompletion: homeworkCompletion || undefined,
          parentNotified,
          parentFeedbackDate: parentNotified ? parentFeedbackDate : undefined,
          observations: observations.trim(),
          strengths: strengths.trim(),
          areasToImprove: areasToImprove.trim(),
          actionPlan: actionPlan.trim(),
        });
      } else {
        await addPedagogicalFollowUp({
          studentId,
          subject: subject.trim() || 'Bilan Général',
          tutorId: selectedTutor?.id,
          tutorName: selectedTutor?.fullName,
          periodLabel: periodLabel.trim() || 'Suivi Continu',
          dateISO,
          followUpType,
          score: parsedScore,
          maxScore: parsedScore !== undefined ? 20 : undefined,
          masteryLevel,
          participationLevel: participationLevel || undefined,
          homeworkCompletion: homeworkCompletion || undefined,
          parentNotified,
          parentFeedbackDate: parentNotified ? parentFeedbackDate : undefined,
          observations: observations.trim(),
          strengths: strengths.trim(),
          areasToImprove: areasToImprove.trim(),
          actionPlan: actionPlan.trim(),
        });
      }
      handleClose();
    } catch (err) {
      console.error('Erreur sauvegarde suivi pédagogique:', err);
      showToast("Erreur lors de l'enregistrement du suivi pédagogique.", 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isFollowUpModalOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <BookOpenCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {editingFollowUp
                  ? 'Modifier le Suivi Pédagogique'
                  : 'Nouvelle Fiche de Suivi Pédagogique'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Évaluation, maîtrise des compétences, assiduité et recommandations
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {/* Student & Subject Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Élève concerné <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <select
                  value={studentId}
                  onChange={(e) => handleStudentChange(e.target.value)}
                  disabled={Boolean(followUpTargetStudent) || Boolean(editingFollowUp)}
                  required
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none disabled:opacity-70"
                >
                  <option value="">Sélectionner un élève...</option>
                  {activeStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} · {s.level} ({s.matricule})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Matière / Domaine <span className="text-rose-500">*</span>
              </label>
              <select
                value={subject}
                onChange={(e) => handleSubjectChange(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {subjectOptions.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tutor, Date, Period */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Encadreur Référent
              </label>
              <select
                value={tutorId}
                onChange={(e) => setTutorId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Direction / Sans encadreur spécifique</option>
                {safeTutors.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName} ({t.matricule})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Date du suivi <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="date"
                  value={dateISO}
                  onChange={(e) => setDateISO(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Période / Trimestre <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                list="pedagogical-period-suggestions"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                maxLength={100}
                required
                placeholder="Ex : Décembre 2026"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              <datalist id="pedagogical-period-suggestions">
                {periodOptions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Type, Score, Mastery */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Type de suivi
              </label>
              <select
                value={followUpType}
                onChange={(e) => setFollowUpType(e.target.value as PedagogicalFollowUpType)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {FOLLOW_UP_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Note obtenue (/20) <span className="text-slate-400 font-normal">(optionnel)</span>
              </label>
              <div className="relative">
                <Award className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-indigo-500" />
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.25}
                  value={scoreInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setScoreInput(val);
                    const n = Number(val);
                    if (val !== '' && !Number.isNaN(n)) {
                      if (n >= 14) setMasteryLevel('Acquis');
                      else if (n >= 11) setMasteryLevel("En cours d'acquisition");
                      else if (n >= 9) setMasteryLevel('À consolider');
                      else setMasteryLevel('Fragile');
                    }
                  }}
                  placeholder="Ex: 14.5"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-12 py-2 font-mono text-xs font-bold text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                  / 20
                </span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Niveau de Maîtrise <span className="text-rose-500">*</span>
              </label>
              <select
                value={masteryLevel}
                onChange={(e) => setMasteryLevel(e.target.value as MasteryLevel)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {MASTERY_LEVELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Participation & Homework */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Participation en séance
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {PARTICIPATION_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() =>
                      setParticipationLevel((prev) => (prev === lvl ? '' : lvl))
                    }
                    className={`rounded-lg py-1.5 px-2 text-[11px] font-semibold border transition-colors cursor-pointer ${
                      participationLevel === lvl
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Travail personnel / Devoirs
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {HOMEWORK_COMPLETIONS.map((hw) => (
                  <button
                    key={hw}
                    type="button"
                    onClick={() =>
                      setHomeworkCompletion((prev) => (prev === hw ? '' : hw))
                    }
                    className={`rounded-lg py-1.5 px-2 text-[11px] font-semibold border transition-colors cursor-pointer ${
                      homeworkCompletion === hw
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    {hw}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Observations */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />
                <span>Observations pédagogiques détaillées <span className="text-rose-500">*</span></span>
              </label>
              <span className="text-[10px] font-mono text-slate-400">
                {observations.length}/1000
              </span>
            </div>
            <textarea
              rows={3}
              maxLength={1000}
              required
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder="Décrivez les notions abordées, le degré d'assimilation, l'attitude de l'élève en séance et les résultats observés..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none resize-y"
            />
          </div>

          {/* Strengths & Areas to improve */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 mb-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Points forts constatés</span>
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                placeholder="Ex: Bonne maîtrise du calcul algébrique, concentration..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5 mb-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Difficultés / Points à consolider</span>
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={areasToImprove}
                onChange={(e) => setAreasToImprove(e.target.value)}
                placeholder="Ex: Rédaction des démonstrations, gestion du temps..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Action Plan */}
          <div>
            <label className="font-semibold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 mb-1.5">
              <Target className="h-3.5 w-3.5" />
              <span>Plan d'action &amp; Recommandations pour les prochaines séances</span>
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={actionPlan}
              onChange={(e) => setActionPlan(e.target.value)}
              placeholder="Ex: Reprendre les exercices types brevet sur les équations, prévoir un devoir surveillé vendredi..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Parent Notification Toggle */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={parentNotified}
                onChange={(e) => setParentNotified(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <PhoneCall className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Parent / Tuteur légal informé
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  {selectedStudent
                    ? `Tuteur : ${selectedStudent.guardianName} (${selectedStudent.guardianPhone})`
                    : 'Cocher si un retour a été transmis à la famille'}
                </span>
              </div>
            </label>

            {parentNotified && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Date :</span>
                <input
                  type="date"
                  value={parentFeedbackDate}
                  onChange={(e) => setParentFeedbackDate(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            )}
          </div>

          {/* Footer Submit Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {isSubmitting
                  ? 'Enregistrement...'
                  : editingFollowUp
                  ? 'Mettre à jour la fiche'
                  : 'Enregistrer le suivi'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
