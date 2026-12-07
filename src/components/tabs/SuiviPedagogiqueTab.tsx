import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Search,
  Plus,
  Download,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Award,
  Users,
  Eye,
  Edit,
  Trash2,
  PhoneCall,
  TrendingUp,
  TrendingDown,
  ClipboardCheck,
  GraduationCap,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { MasteryLevel, PedagogicalFollowUp, Student } from '../../types';
import {
  FOLLOW_UP_TYPES,
  MASTERY_LEVELS,
  computeStudentPedagogicalSummary,
  exportPedagogicalFollowUpsCSV,
  getFollowUpTypeBadgeStyle,
  getMasteryBadgeStyle,
  sortFollowUpsDescending,
} from '../../utils/pedagogicalUtils';
import { DEFAULT_PROMOTION, getAllAvailablePromotions } from '../../utils/promotionUtils';
import {
  matchesFollowUpYear,
  matchesStudentYear,
  matchesSupervisionYear,
} from '../../utils/yearArchiveUtils';
import { downloadCohortPedagogicalSummaryPDF, downloadStudentPedagogicalReportPDF } from '../../utils/pdfExportUtils';
import { StudentDetailModal } from '../modals/StudentDetailModal';
import { ConfirmDeleteModal } from '../modals/ConfirmDeleteModal';
import { AcademicPerformanceLineChart } from '../pedagogie/AcademicPerformanceLineChart';

type ViewMode = 'students' | 'journal';
type StudentSort = 'alerts-first' | 'recent-followup' | 'name' | 'avg-desc' | 'avg-asc';

export const SuiviPedagogiqueTab: React.FC = () => {
  const {
    students,
    tutors,
    pedagogicalFollowUps,
    sessionSupervisions,
    openFollowUpModal,
    deletePedagogicalFollowUp,
    togglePedagogicalParentNotified,
    campus,
    currentUser,
    showToast,
    selectedYear,
  } = useApp();

  const [viewMode, setViewMode] = useState<ViewMode>('students');
  const [search, setSearch] = useState('');
  const [cycleFilter, setCycleFilter] = useState('all');
  const [promotionFilter, setPromotionFilter] = useState('all');
  const [tutorFilter, setTutorFilter] = useState('all');
  const [masteryFilter, setMasteryFilter] = useState<string>('all');
  const [onlyActive, setOnlyActive] = useState(true);
  const [sortBy, setSortBy] = useState<StudentSort>('alerts-first');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [parentFilter, setParentFilter] = useState<'all' | 'notified' | 'pending'>('all');

  const [selectedStudentDetail, setSelectedStudentDetail] = useState<Student | null>(null);
  const [followUpToDelete, setFollowUpToDelete] = useState<PedagogicalFollowUp | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isExportingCohortPdf, setIsExportingCohortPdf] = useState(false);

  const safeFollowUps = useMemo(
    () =>
      selectedYear === 'all'
        ? pedagogicalFollowUps || []
        : (pedagogicalFollowUps || []).filter((f) => matchesFollowUpYear(f, selectedYear)),
    [pedagogicalFollowUps, selectedYear]
  );
  const safeSupervisions = useMemo(
    () =>
      selectedYear === 'all'
        ? sessionSupervisions || []
        : (sessionSupervisions || []).filter((s) => matchesSupervisionYear(s, selectedYear)),
    [sessionSupervisions, selectedYear]
  );
  const safeStudents = useMemo(() => {
    const raw = students || [];
    if (selectedYear === 'all') return raw;
    const followUpStudentIds = new Set(safeFollowUps.map((f) => f.studentId));
    return raw.filter(
      (s) => matchesStudentYear(s, selectedYear) || followUpStudentIds.has(s.id)
    );
  }, [students, selectedYear, safeFollowUps]);
  const safeTutors = tutors || [];

  const availablePromotions = useMemo(
    () => getAllAvailablePromotions(safeStudents),
    [safeStudents]
  );

  // Compute live summary for every student
  const allSummaries = useMemo(
    () =>
      safeStudents.map((stu) =>
        computeStudentPedagogicalSummary(stu, safeFollowUps, safeSupervisions, safeTutors)
      ),
    [safeStudents, safeFollowUps, safeSupervisions, safeTutors]
  );

  // Global KPI stats (computed on active students by default for operational relevance)
  const activeSummaries = useMemo(
    () => allSummaries.filter((s) => s.student.tutoringStatus === 'Actif'),
    [allSummaries]
  );

  const followedActiveCount = useMemo(
    () => activeSummaries.filter((s) => s.followUpsCount > 0).length,
    [activeSummaries]
  );

  const globalScoredEntries = useMemo(
    () => safeFollowUps.filter((f) => typeof f.score === 'number' && !Number.isNaN(f.score)),
    [safeFollowUps]
  );

  const globalAverageScore = useMemo(() => {
    if (globalScoredEntries.length === 0) return null;
    const sum = globalScoredEntries.reduce(
      (acc, f) => acc + ((f.score ?? 0) * 20) / (f.maxScore || 20),
      0
    );
    return Math.round((sum / globalScoredEntries.length) * 10) / 10;
  }, [globalScoredEntries]);

  const pedagogicalAlertCount = useMemo(
    () => activeSummaries.filter((s) => s.isPedagogicalAlert).length,
    [activeSummaries]
  );

  const globalAttendanceStats = useMemo(() => {
    const done = safeSupervisions.filter(
      (s) => s.supervisionStatus === 'Fait' || s.catchUpStatus === 'Rattrapé'
    ).length;
    const total = safeSupervisions.length;
    return {
      done,
      total,
      rate: total > 0 ? Math.round((done / total) * 100) : null,
    };
  }, [safeSupervisions]);

  // Mastery distribution chart data
  const masteryDistributionData = useMemo(() => {
    const counts: Record<MasteryLevel, number> = {
      Acquis: 0,
      "En cours d'acquisition": 0,
      'À consolider': 0,
      Fragile: 0,
    };
    for (const s of activeSummaries) {
      if (s.latestMastery && counts[s.latestMastery] !== undefined) {
        counts[s.latestMastery] += 1;
      }
    }
    return [
      { name: 'Acquis', count: counts['Acquis'], color: '#10b981' },
      { name: 'En cours', count: counts["En cours d'acquisition"], color: '#6366f1' },
      { name: 'À consolider', count: counts['À consolider'], color: '#f59e0b' },
      { name: 'Fragile', count: counts['Fragile'], color: '#f43f5e' },
    ];
  }, [activeSummaries]);

  // Filtered & sorted student summaries
  const filteredSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = allSummaries.filter((sum) => {
      const stu = sum.student;
      if (onlyActive && stu.tutoringStatus !== 'Actif') return false;

      if (cycleFilter !== 'all') {
        const lvl = (stu.level || '').toLowerCase();
        const stream = String(stu.stream || '');
        if (cycleFilter === 'Primaire' && stream !== 'Primaire' && !/cm|ce|cp|ci/i.test(lvl)) return false;
        if (cycleFilter === 'Collège' && stream !== 'Collège' && !/3ème|4ème|5ème|6ème|bepc/i.test(lvl)) return false;
        if (cycleFilter === 'Lycée' && stream !== 'Lycée' && !/terminale|première|seconde|bac/i.test(lvl)) return false;
      }

      if (promotionFilter !== 'all' && (stu.promotion || DEFAULT_PROMOTION) !== promotionFilter) {
        return false;
      }

      if (tutorFilter !== 'all') {
        const tutorMatches =
          stu.tutorId === tutorFilter ||
          (stu.tutorIds || []).includes(tutorFilter) ||
          (stu.tutorAssignments || []).some((a) => a.tutorId === tutorFilter) ||
          sum.followUps.some((f) => f.tutorId === tutorFilter);
        if (!tutorMatches) return false;
      }

      if (masteryFilter === 'alert' && !sum.isPedagogicalAlert) return false;
      if (masteryFilter === 'unfollowed' && sum.followUpsCount > 0) return false;
      if (
        masteryFilter !== 'all' &&
        masteryFilter !== 'alert' &&
        masteryFilter !== 'unfollowed' &&
        sum.latestMastery !== masteryFilter
      ) {
        return false;
      }

      if (parentFilter === 'pending' && sum.pendingParentNotificationCount === 0) return false;
      if (parentFilter === 'notified' && sum.parentNotifiedCount === 0) return false;

      if (!q) return true;
      return (
        (stu.fullName || '').toLowerCase().includes(q) ||
        (stu.matricule || '').toLowerCase().includes(q) ||
        (stu.level || '').toLowerCase().includes(q) ||
        (stu.subjects || []).some((sub) => sub.toLowerCase().includes(q)) ||
        sum.followUps.some(
          (f) =>
            (f.observations || '').toLowerCase().includes(q) ||
            (f.tutorName || '').toLowerCase().includes(q)
        )
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'alerts-first') {
        if (a.isPedagogicalAlert !== b.isPedagogicalAlert) {
          return a.isPedagogicalAlert ? -1 : 1;
        }
        return (b.latestFollowUp?.dateISO || '').localeCompare(a.latestFollowUp?.dateISO || '');
      }
      if (sortBy === 'recent-followup') {
        return (b.latestFollowUp?.dateISO || '').localeCompare(a.latestFollowUp?.dateISO || '');
      }
      if (sortBy === 'avg-desc') {
        return (b.averageScore ?? -1) - (a.averageScore ?? -1);
      }
      if (sortBy === 'avg-asc') {
        return (a.averageScore ?? 99) - (b.averageScore ?? 99);
      }
      return (a.student.fullName || '').localeCompare(b.student.fullName || '');
    });
  }, [
    allSummaries,
    onlyActive,
    cycleFilter,
    promotionFilter,
    tutorFilter,
    masteryFilter,
    parentFilter,
    search,
    sortBy,
  ]);

  const filteredStudentIds = useMemo(
    () => new Set(filteredSummaries.map((s) => s.student.id)),
    [filteredSummaries]
  );

  // Filtered chronological follow-up journal
  const filteredJournal = useMemo(() => {
    const q = search.trim().toLowerCase();
    const studentMap = new Map(safeStudents.map((s) => [s.id, s]));

    return sortFollowUpsDescending(safeFollowUps).filter((fu) => {
      const stu = studentMap.get(fu.studentId);
      if (onlyActive && stu && stu.tutoringStatus !== 'Actif') return false;
      if (tutorFilter !== 'all' && fu.tutorId !== tutorFilter) return false;
      if (typeFilter !== 'all' && fu.followUpType !== typeFilter) return false;
      if (
        masteryFilter !== 'all' &&
        masteryFilter !== 'alert' &&
        masteryFilter !== 'unfollowed' &&
        fu.masteryLevel !== masteryFilter
      ) {
        return false;
      }
      if (masteryFilter === 'alert' && fu.masteryLevel !== 'Fragile' && fu.followUpType !== 'Alerte Difficulté') {
        return false;
      }
      if (parentFilter === 'notified' && !fu.parentNotified) return false;
      if (parentFilter === 'pending' && fu.parentNotified) return false;

      if (!q) return true;
      return (
        (fu.studentName || '').toLowerCase().includes(q) ||
        (fu.studentMatricule || '').toLowerCase().includes(q) ||
        (fu.subject || '').toLowerCase().includes(q) ||
        (fu.tutorName || '').toLowerCase().includes(q) ||
        (fu.observations || '').toLowerCase().includes(q) ||
        (fu.periodLabel || '').toLowerCase().includes(q)
      );
    });
  }, [safeFollowUps, safeStudents, onlyActive, tutorFilter, typeFilter, masteryFilter, parentFilter, search]);

  const handleExportCohortPdf = async () => {
    if (isExportingCohortPdf) return;
    setIsExportingCohortPdf(true);
    try {
      await downloadCohortPedagogicalSummaryPDF({
        summaries: filteredSummaries,
        filterLabel: `${cycleFilter === 'all' ? 'Tous cycles' : cycleFilter} · ${onlyActive ? 'Élèves actifs' : 'Tous statuts'}`,
        campusName: campus,
        agentName: currentUser?.fullName,
      });
      showToast('Synthèse pédagogique PDF téléchargée avec succès.', 'success');
    } catch (e) {
      console.error('Erreur export synthèse pédagogique PDF:', e);
      showToast('Erreur lors de la génération du PDF.', 'warning');
    } finally {
      setIsExportingCohortPdf(false);
    }
  };

  const handleDownloadStudentPdf = async (stu: Student) => {
    try {
      await downloadStudentPedagogicalReportPDF({
        student: stu,
        followUps: safeFollowUps,
        supervisions: safeSupervisions,
        tutors: safeTutors,
        campusName: campus,
        agentName: currentUser?.fullName,
      });
      showToast(`Bilan pédagogique PDF généré pour ${stu.fullName}.`, 'success');
    } catch (e) {
      showToast('Erreur lors de la génération du bilan élève.', 'warning');
    }
  };

  return (
    <div className="space-y-6">
      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          onClick={() => {
            setMasteryFilter('all');
            setViewMode('students');
          }}
          className={`rounded-2xl border p-4 cursor-pointer transition-all ${
            masteryFilter === 'all'
              ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-500/20 shadow-sm'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Couverture Suivi Élèves
            </span>
            <Users className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white">
            {followedActiveCount}{' '}
            <span className="text-sm font-normal text-slate-400">/ {activeSummaries.length}</span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {safeFollowUps.length} fiche{safeFollowUps.length > 1 ? 's' : ''} de suivi enregistrée{safeFollowUps.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Moyenne Générale Centre
            </span>
            <Award className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {globalAverageScore !== null ? `${globalAverageScore.toFixed(1)} / 20` : '—'}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Sur {globalScoredEntries.length} évaluation{globalScoredEntries.length > 1 ? 's' : ''} notée{globalScoredEntries.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Assiduité &amp; Tenue Séances
            </span>
            <ClipboardCheck className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-sky-600 dark:text-sky-400">
            {globalAttendanceStats.rate !== null ? `${globalAttendanceStats.rate}%` : '—'}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {globalAttendanceStats.done} séance{globalAttendanceStats.done > 1 ? 's' : ''} tenue{globalAttendanceStats.done > 1 ? 's' : ''} / {globalAttendanceStats.total}
          </span>
        </div>

        <div
          onClick={() => {
            setMasteryFilter((prev) => (prev === 'alert' ? 'all' : 'alert'));
            setViewMode('students');
          }}
          className={`rounded-2xl border p-4 cursor-pointer transition-all ${
            masteryFilter === 'alert'
              ? 'border-rose-600 bg-rose-50/50 dark:bg-rose-950/30 ring-2 ring-rose-500/20 shadow-sm'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              Alertes Pédagogiques
            </span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-rose-600 dark:text-rose-400">
            {pedagogicalAlertCount}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Fragilité, moyenne &lt; 10 ou rattrapages
          </span>
        </div>
      </div>

      {/* Header Action Bar & View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('students')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                viewMode === 'students'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Synthèse par Élève ({filteredSummaries.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('journal')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                viewMode === 'journal'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Journal des Suivis ({filteredJournal.length})
            </button>
          </div>

          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher élève, matière, encadreur, observation..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-10 pr-4 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 shadow-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCohortPdf}
            disabled={isExportingCohortPdf || filteredSummaries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 dark:border-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExportingCohortPdf ? 'Génération...' : 'Synthèse PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportPedagogicalFollowUpsCSV(filteredJournal);
              showToast(`Export CSV généré (${filteredJournal.length} fiche(s)).`, 'success');
            }}
            disabled={filteredJournal.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Exporter CSV</span>
          </button>

          <button
            type="button"
            onClick={() => openFollowUpModal()}
            disabled={safeStudents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Nouveau Suivi Élève</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xs text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-700 p-0.5">
            {(['all', 'Primaire', 'Collège', 'Lycée'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCycleFilter(c)}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  cycleFilter === c
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {c === 'all' ? 'Tous Cycles' : c}
              </button>
            ))}
          </div>

          <select
            value={promotionFilter}
            onChange={(e) => setPromotionFilter(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">Toutes promotions</option>
            {availablePromotions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={tutorFilter}
            onChange={(e) => setTutorFilter(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">Tous encadreurs</option>
            {safeTutors.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName}
              </option>
            ))}
          </select>

          <select
            value={masteryFilter}
            onChange={(e) => setMasteryFilter(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">Tous niveaux de maîtrise</option>
            <option value="alert">Alertes pédagogiques uniquement</option>
            <option value="unfollowed">Élèves sans suivi saisi</option>
            {MASTERY_LEVELS.map((m) => (
              <option key={m} value={m}>
                Maîtrise : {m}
              </option>
            ))}
          </select>

          {viewMode === 'journal' && (
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">Tous types de suivi</option>
              {FOLLOW_UP_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}

          <select
            value={parentFilter}
            onChange={(e) => setParentFilter(e.target.value as any)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">Retours parents : Tous</option>
            <option value="pending">Parents à informer</option>
            <option value="notified">Parents informés</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyActive}
              onChange={(e) => setOnlyActive(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span>Actifs uniquement</span>
          </label>

          {viewMode === 'students' && (
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as StudentSort)}
              className="rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/40 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer"
            >
              <option value="alerts-first">Tri : Alertes d&apos;abord</option>
              <option value="recent-followup">Tri : Dernier suivi récent</option>
              <option value="avg-desc">Tri : Moyenne décroissante</option>
              <option value="avg-asc">Tri : Moyenne croissante</option>
              <option value="name">Tri : Nom (A-Z)</option>
            </select>
          )}
        </div>
      </div>

      {/* Pedagogical Visual Analytics: Recharts LineChart + Mastery Distribution BarChart */}
      <div
        className={`grid grid-cols-1 gap-4 ${
          followedActiveCount > 0 && viewMode === 'students' ? 'lg:grid-cols-12' : ''
        }`}
      >
        <div
          className={
            followedActiveCount > 0 && viewMode === 'students' ? 'lg:col-span-7' : 'col-span-1'
          }
        >
          <AcademicPerformanceLineChart
            followUps={safeFollowUps}
            students={safeStudents}
            filteredStudentIds={filteredStudentIds}
            onAddEvaluation={(stu) => openFollowUpModal(stu ? { student: stu } : undefined)}
          />
        </div>

        {followedActiveCount > 0 && viewMode === 'students' && (
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Répartition des Niveaux de Maîtrise
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Dernier bilan des élèves actifs évalués
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                {followedActiveCount} / {activeSummaries.length} suivis
              </span>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={masteryDistributionData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} stroke="#94a3b8" />
                  <Tooltip
                    contentStyle={{
                      fontSize: '11px',
                      borderRadius: '10px',
                      border: '1px solid #334155',
                      backgroundColor: '#0f172a',
                      color: '#f8fafc',
                    }}
                    formatter={(value: any) => [`${value} élève(s)`, 'Effectif']}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={50}>
                    {masteryDistributionData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* VIEW 1: STUDENTS SYNTHESIS TABLE */}
      {viewMode === 'students' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-100 dark:bg-slate-750 text-slate-700 dark:text-slate-200 uppercase tracking-wider text-[10px] font-semibold border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-3 px-4">Élève &amp; Niveau</th>
                  <th className="py-3 px-4 text-center">Suivis</th>
                  <th className="py-3 px-4 text-center">Moyenne (/20)</th>
                  <th className="py-3 px-4">Maîtrise Actuelle</th>
                  <th className="py-3 px-4">Assiduité Séances</th>
                  <th className="py-3 px-4">Dernière Observation &amp; Plan</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {safeStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-14 text-center text-slate-400">
                      <GraduationCap className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p className="font-semibold text-slate-700 dark:text-slate-200">
                        Aucun élève inscrit pour le moment
                      </p>
                      <p className="text-[11px] mt-0.5">
                        Inscrivez un élève depuis le registre scolaire pour démarrer son suivi pédagogique.
                      </p>
                    </td>
                  </tr>
                ) : filteredSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <BookOpenCheck className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p className="font-semibold text-slate-700 dark:text-slate-200">
                        Aucun élève ne correspond à ces critères
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredSummaries.map((sum) => {
                    const stu = sum.student;
                    const mStyle = getMasteryBadgeStyle(sum.latestMastery || undefined);
                    return (
                      <tr
                        key={stu.id}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-750/70 transition-colors ${
                          sum.isPedagogicalAlert ? 'bg-rose-50/30 dark:bg-rose-950/10' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-xs font-bold text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-500/20">
                              {(stu.fullName || 'E')
                                .split(' ')
                                .map((n) => n[0])
                                .slice(0, 2)
                                .join('')}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedStudentDetail(stu)}
                                  className="font-bold text-xs text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 text-left truncate cursor-pointer"
                                >
                                  {stu.fullName}
                                </button>
                                {sum.isPedagogicalAlert && (
                                  <span
                                    title={sum.alertReasons.join(' · ')}
                                    className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 shrink-0"
                                  >
                                    <AlertTriangle className="h-2.5 w-2.5" />
                                    Alerte
                                  </span>
                                )}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                                <span className="font-mono">{stu.matricule}</span> · {stu.level} ({stu.stream})
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                            {sum.followUpsCount}
                          </span>
                          {sum.pendingParentNotificationCount > 0 && (
                            <div className="text-[9.5px] text-amber-600 dark:text-amber-400 font-medium">
                              {sum.pendingParentNotificationCount} à transmettre
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          {sum.averageScore !== null ? (
                            <div className="inline-flex flex-col items-center">
                              <span
                                className={`font-mono font-bold text-xs ${
                                  sum.averageScore >= 14
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : sum.averageScore >= 10
                                    ? 'text-indigo-600 dark:text-indigo-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {sum.averageScore.toFixed(1)}/20
                              </span>
                              {sum.scoreDelta !== null && sum.scoreDelta !== 0 && (
                                <span
                                  className={`inline-flex items-center gap-0.5 text-[9.5px] font-bold ${
                                    sum.scoreDelta > 0 ? 'text-emerald-600' : 'text-rose-600'
                                  }`}
                                >
                                  {sum.scoreDelta > 0 ? (
                                    <TrendingUp className="h-2.5 w-2.5" />
                                  ) : (
                                    <TrendingDown className="h-2.5 w-2.5" />
                                  )}
                                  {sum.scoreDelta > 0 ? `+${sum.scoreDelta}` : sum.scoreDelta}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold ${mStyle.bg} ${mStyle.text} ${mStyle.border}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${mStyle.dot}`} />
                            <span>{sum.latestMastery || 'Non évalué'}</span>
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          {sum.totalSupervisedSessions > 0 ? (
                            <div>
                              <div className="font-mono font-bold text-xs text-slate-800 dark:text-slate-200">
                                {sum.attendanceRate}%{' '}
                                <span className="text-[10px] font-normal text-slate-400">
                                  ({sum.sessionsDoneCount} Fait)
                                </span>
                              </div>
                              {sum.sessionsToCatchUpPendingCount > 0 && (
                                <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                                  {sum.sessionsToCatchUpPendingCount} à rattraper
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {stu.sessionsPerWeek || 3} séa./sem. prévues
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 max-w-[260px]">
                          {sum.latestFollowUp ? (
                            <div className="space-y-0.5">
                              <div className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {sum.latestFollowUp.subject} · {sum.latestFollowUp.dateFr}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                                {sum.latestFollowUp.observations}
                              </p>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">
                              Aucune observation enregistrée
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openFollowUpModal({ student: stu })}
                              title="Ajouter un nouveau suivi pédagogique pour cet élève"
                              className="inline-flex h-7 items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-2.5 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Suivi</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setSelectedStudentDetail(stu)}
                              title="Ouvrir le carnet pédagogique complet de l'élève"
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Carnet</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDownloadStudentPdf(stu)}
                              title="Télécharger le Bilan Pédagogique Individuel PDF"
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-2 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer"
                            >
                              <Download className="h-3 w-3" />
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
        </div>
      )}

      {/* VIEW 2: CHRONOLOGICAL FOLLOW-UP JOURNAL */}
      {viewMode === 'journal' && (
        <div className="space-y-3">
          {filteredJournal.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-12 text-center space-y-2">
              <BookOpenCheck className="h-8 w-8 text-indigo-400 mx-auto opacity-70" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Aucune fiche de suivi pédagogique trouvée
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cliquez sur « Nouveau Suivi Élève » pour enregistrer une évaluation, observation ou entretien parent.
              </p>
            </div>
          ) : (
            filteredJournal.map((fu) => {
              const mStyle = getMasteryBadgeStyle(fu.masteryLevel);
              const targetStudent = safeStudents.find((s) => s.id === fu.studentId) || null;
              return (
                <div
                  key={fu.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => targetStudent && setSelectedStudentDetail(targetStudent)}
                          className="font-bold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                        >
                          {fu.studentName}
                        </button>
                        <span className="text-[11px] font-mono text-slate-400">
                          {fu.studentMatricule} · {fu.studentLevel}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${getFollowUpTypeBadgeStyle(
                            fu.followUpType
                          )}`}
                        >
                          {fu.followUpType}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${mStyle.bg} ${mStyle.text} ${mStyle.border}`}
                        >
                          {fu.masteryLevel}
                        </span>
                        {typeof fu.score === 'number' && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-600 text-white">
                            <Award className="h-3 w-3" />
                            {fu.score}/{fu.maxScore || 20}
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {fu.subject}
                        </span>
                        <span>· {fu.dateFr} ({fu.periodLabel})</span>
                        {fu.tutorName && <span>· Encadreur : {fu.tutorName}</span>}
                        {fu.participationLevel && <span>· Participation : {fu.participationLevel}</span>}
                        {fu.homeworkCompletion && <span>· Devoirs : {fu.homeworkCompletion}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => togglePedagogicalParentNotified(fu.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                          fu.parentNotified
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                            : 'bg-slate-50 dark:bg-slate-750 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                        }`}
                      >
                        <PhoneCall className="h-3 w-3" />
                        <span>{fu.parentNotified ? 'Parent informé' : 'À informer'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openFollowUpModal({ student: targetStudent, followUp: fu })}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        title="Modifier"
                      >
                        <Edit className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setFollowUpToDelete(fu)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        title="Supprimer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                    {fu.observations}
                  </p>

                  {(fu.strengths || fu.areasToImprove || fu.actionPlan) && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-[11px]">
                      {fu.strengths && (
                        <div className="text-emerald-700 dark:text-emerald-300">
                          <strong>Points forts :</strong> {fu.strengths}
                        </div>
                      )}
                      {fu.areasToImprove && (
                        <div className="text-amber-700 dark:text-amber-300">
                          <strong>À améliorer :</strong> {fu.areasToImprove}
                        </div>
                      )}
                      {fu.actionPlan && (
                        <div className="text-indigo-700 dark:text-indigo-300">
                          <strong>Plan d&apos;action :</strong> {fu.actionPlan}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="text-[10px] text-slate-400 flex items-center justify-between">
                    <span>
                      Saisi par {fu.agentName} ({fu.agentRole})
                    </span>
                    {fu.parentNotified && fu.parentFeedbackDate && (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        Parent informé le {fu.parentFeedbackDate}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Student 360 Detail Modal opened directly on Pedagogy tab */}
      <StudentDetailModal
        isOpen={!!selectedStudentDetail}
        onClose={() => setSelectedStudentDetail(null)}
        student={selectedStudentDetail}
        initialSubTab="pedagogy"
      />

      {/* Delete confirmation */}
      <ConfirmDeleteModal
        isOpen={!!followUpToDelete}
        title="Supprimer cette fiche de suivi ?"
        message={
          followUpToDelete
            ? `Voulez-vous supprimer le suivi "${followUpToDelete.subject}" du ${followUpToDelete.dateFr} pour ${followUpToDelete.studentName} ?`
            : ''
        }
        isDeleting={isDeleting}
        onClose={() => setFollowUpToDelete(null)}
        onConfirm={async () => {
          if (!followUpToDelete) return;
          setIsDeleting(true);
          try {
            await deletePedagogicalFollowUp(followUpToDelete.id);
            setFollowUpToDelete(null);
          } finally {
            setIsDeleting(false);
          }
        }}
      />
    </div>
  );
};
