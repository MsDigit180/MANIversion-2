import React, { useMemo, useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Search,
  RotateCcw,
  Layers,
  MapPin,
  FileSpreadsheet,
  ClipboardCheck,
  MessageSquarePlus,
  Check,
  X,
  UserCheck,
  Sparkles,
  ArrowRight,
  Download,
  History,
  CalendarCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionSupervision } from '../../types';
import { formatISODateToFrench, formatSessionHours } from '../../utils/dateUtils';
import { matchesSupervisionYear } from '../../utils/yearArchiveUtils';
import { downloadWeeklySupervisionPDF } from '../../utils/pdfExportUtils';
import { SupervisionMonthlyPieChart } from './SupervisionMonthlyPieChart';
import {
  ScheduledCourseOccurrence,
  downloadCatchUpsCSV,
  downloadSupervisionCSV,
  getFrenchDayFromISO,
  getScheduledOccurrencesForDate,
  getTodayISO,
  getWeekDatesISO,
  shiftISODate,
} from '../../utils/sessionSupervisionUtils';

type SupervisionMode = 'day' | 'week' | 'catchups';
type StatusFilter = 'all' | 'unchecked' | 'Fait' | 'À rattraper';
type CatchUpFilter = 'pending' | 'done' | 'all';

const REASON_PRESETS = [
  'Absence élève',
  'Absence encadreur',
  'Empêchement / Retard',
  'Jour férié / Fermeture',
  'Report convenu avec le parent',
];

interface SessionSupervisionViewProps {
  onOpenTimetables?: () => void;
}

export const SessionSupervisionView: React.FC<SessionSupervisionViewProps> = ({
  onOpenTimetables,
}) => {
  const {
    tutors,
    sessionSupervisions,
    recordSessionSupervision,
    bulkMarkSessionsDone,
    markSessionCatchUpDone,
    updateSessionSupervisionReason,
    deleteSessionSupervision,
    supervisionViewMode: mode,
    setSupervisionViewMode: setMode,
    setCurrentTab,
    showToast,
    campus,
    currentUser,
    selectedYear,
  } = useApp();

  const [selectedDateISO, setSelectedDateISO] = useState<string>(() => getTodayISO());
  const [search, setSearch] = useState('');
  const [tutorFilter, setTutorFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [catchUpFilter, setCatchUpFilter] = useState<CatchUpFilter>('pending');
  const [isGeneratingWeeklyPdf, setIsGeneratingWeeklyPdf] = useState(false);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(true);

  // Inline reason editor state
  const [editingReasonId, setEditingReasonId] = useState<string | null>(null);
  const [reasonDraft, setReasonDraft] = useState('');

  // Inline catch-up completion state
  const [completingCatchUpId, setCompletingCatchUpId] = useState<string | null>(null);
  const [catchUpDateDraft, setCatchUpDateDraft] = useState<string>(() => getTodayISO());
  const [catchUpNotesDraft, setCatchUpNotesDraft] = useState<string>('');

  const safeTutors = tutors || [];
  const safeSupervisions = useMemo(
    () =>
      selectedYear === 'all'
        ? sessionSupervisions || []
        : (sessionSupervisions || []).filter((s) => matchesSupervisionYear(s, selectedYear)),
    [sessionSupervisions, selectedYear]
  );

  useEffect(() => {
    if (selectedYear === 'all') {
      const today = getTodayISO();
      if (selectedDateISO.slice(0, 4) !== today.slice(0, 4)) {
        setSelectedDateISO(today);
      }
      return;
    }
    if (selectedDateISO.slice(0, 4) !== selectedYear) {
      const monthDay = selectedDateISO.slice(5);
      const safeMonthDay = monthDay === '02-29' ? '02-28' : monthDay;
      setSelectedDateISO(`${selectedYear}-${safeMonthDay}`);
    }
  }, [selectedYear]);

  const totalConfiguredSlots = useMemo(
    () =>
      safeTutors.reduce(
        (acc, t) =>
          acc + (t?.sessions || []).filter((s) => s && s.status !== 'Annulée').length,
        0
      ),
    [safeTutors]
  );

  // Global catch-up stats
  const allCatchUpRecords = useMemo(
    () =>
      safeSupervisions
        .filter((s) => s && s.supervisionStatus === 'À rattraper')
        .sort((a, b) => (b.dateISO || '').localeCompare(a.dateISO || '')),
    [safeSupervisions]
  );

  const pendingCatchUpsCount = useMemo(
    () => allCatchUpRecords.filter((r) => r.catchUpStatus !== 'Rattrapé').length,
    [allCatchUpRecords]
  );

  // Occurrences for Day mode
  const dayOccurrences = useMemo(
    () => getScheduledOccurrencesForDate(safeTutors, selectedDateISO, safeSupervisions),
    [safeTutors, selectedDateISO, safeSupervisions]
  );

  // Occurrences for Week mode
  const weekDays = useMemo(() => getWeekDatesISO(selectedDateISO), [selectedDateISO]);

  const weekOccurrencesByDay = useMemo(
    () =>
      weekDays.map((dayInfo) => ({
        ...dayInfo,
        occurrences: getScheduledOccurrencesForDate(
          safeTutors,
          dayInfo.dateISO,
          safeSupervisions
        ),
      })),
    [weekDays, safeTutors, safeSupervisions]
  );

  const weekOccurrencesFlat = useMemo(
    () => weekOccurrencesByDay.flatMap((d) => d.occurrences),
    [weekOccurrencesByDay]
  );

  const activeScopeOccurrences =
    mode === 'week' ? weekOccurrencesFlat : dayOccurrences;

  const filterOccurrence = (occ: ScheduledCourseOccurrence): boolean => {
    if (tutorFilter !== 'all' && occ.tutor.id !== tutorFilter) return false;

    const supStatus = occ.supervision?.supervisionStatus;
    if (statusFilter === 'unchecked' && supStatus) return false;
    if (statusFilter === 'Fait' && supStatus !== 'Fait') return false;
    if (statusFilter === 'À rattraper' && supStatus !== 'À rattraper') return false;

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (occ.tutor.fullName || '').toLowerCase().includes(q) ||
      (occ.tutor.matricule || '').toLowerCase().includes(q) ||
      (occ.slot.studentName || '').toLowerCase().includes(q) ||
      (occ.slot.groupName || '').toLowerCase().includes(q) ||
      (occ.slot.subject || '').toLowerCase().includes(q) ||
      (occ.slot.studentLevel || '').toLowerCase().includes(q)
    );
  };

  const filteredDayOccurrences = useMemo(
    () => dayOccurrences.filter(filterOccurrence),
    [dayOccurrences, search, tutorFilter, statusFilter]
  );

  const filteredWeekDays = useMemo(
    () =>
      weekOccurrencesByDay.map((d) => ({
        ...d,
        occurrences: d.occurrences.filter(filterOccurrence),
      })),
    [weekOccurrencesByDay, search, tutorFilter, statusFilter]
  );

  const filteredCatchUps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCatchUpRecords.filter((rec) => {
      if (tutorFilter !== 'all' && rec.tutorId !== tutorFilter) return false;
      if (catchUpFilter === 'pending' && rec.catchUpStatus === 'Rattrapé') return false;
      if (catchUpFilter === 'done' && rec.catchUpStatus !== 'Rattrapé') return false;
      if (!q) return true;
      return (
        (rec.tutorName || '').toLowerCase().includes(q) ||
        (rec.studentName || '').toLowerCase().includes(q) ||
        (rec.groupName || '').toLowerCase().includes(q) ||
        (rec.subject || '').toLowerCase().includes(q) ||
        (rec.reason || '').toLowerCase().includes(q)
      );
    });
  }, [allCatchUpRecords, tutorFilter, catchUpFilter, search]);

  // Historique complet des séances précédemment marquées « Rattrapé »
  const resolvedCatchUpHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeSupervisions
      .filter((rec) => {
        if (!rec || rec.catchUpStatus !== 'Rattrapé') return false;
        if (tutorFilter !== 'all' && rec.tutorId !== tutorFilter) return false;
        if (!q) return true;
        return (
          (rec.tutorName || '').toLowerCase().includes(q) ||
          (rec.studentName || '').toLowerCase().includes(q) ||
          (rec.groupName || '').toLowerCase().includes(q) ||
          (rec.subject || '').toLowerCase().includes(q) ||
          (rec.reason || '').toLowerCase().includes(q) ||
          (rec.catchUpNotes || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const keyB = b.catchUpDate || b.updatedAt || b.dateISO || '';
        const keyA = a.catchUpDate || a.updatedAt || a.dateISO || '';
        return keyB.localeCompare(keyA);
      });
  }, [safeSupervisions, tutorFilter, search]);

  const totalHistoryHours = useMemo(
    () => resolvedCatchUpHistory.reduce((sum, r) => sum + (r.durationHours || 0), 0),
    [resolvedCatchUpHistory]
  );

  // Period KPI stats
  const periodStats = useMemo(() => {
    const total = activeScopeOccurrences.length;
    const totalHours = activeScopeOccurrences.reduce((s, o) => s + o.durationHours, 0);
    const done = activeScopeOccurrences.filter(
      (o) => o.supervision?.supervisionStatus === 'Fait'
    );
    const doneHours = done.reduce((s, o) => s + o.durationHours, 0);
    const toCatchUp = activeScopeOccurrences.filter(
      (o) => o.supervision?.supervisionStatus === 'À rattraper'
    );
    const unchecked = activeScopeOccurrences.filter((o) => !o.supervision);
    const completionRate = total > 0 ? Math.round((done.length / total) * 100) : 0;

    return {
      total,
      totalHours,
      doneCount: done.length,
      doneHours,
      toCatchUpCount: toCatchUp.length,
      uncheckedCount: unchecked.length,
      uncheckedItems: unchecked,
      completionRate,
    };
  }, [activeScopeOccurrences]);

  const handleMarkStatus = async (
    occ: ScheduledCourseOccurrence,
    nextStatus: 'Fait' | 'À rattraper'
  ) => {
    await recordSessionSupervision({
      dateISO: occ.dateISO,
      tutor: occ.tutor,
      slot: occ.slot,
      supervisionStatus: nextStatus,
    });
    if (nextStatus === 'À rattraper' && !occ.supervision?.reason) {
      setEditingReasonId(occ.supervisionId);
      setReasonDraft('');
    } else if (nextStatus === 'Fait' && editingReasonId === occ.supervisionId) {
      setEditingReasonId(null);
      setReasonDraft('');
    }
  };

  const handleSaveReason = async (supervisionId: string, customValue?: string) => {
    const value = customValue !== undefined ? customValue : reasonDraft;
    await updateSessionSupervisionReason(supervisionId, value);
    setEditingReasonId(null);
    setReasonDraft('');
  };

  const handleBulkMarkDone = async () => {
    const scopeList =
      mode === 'week'
        ? filteredWeekDays.flatMap((d) => d.occurrences).filter((o) => !o.supervision)
        : filteredDayOccurrences.filter((o) => !o.supervision);

    if (scopeList.length === 0) {
      showToast('Toutes les séances affichées ont déjà été contrôlées.', 'info');
      return;
    }
    await bulkMarkSessionsDone(
      scopeList.map((o) => ({ dateISO: o.dateISO, tutor: o.tutor, slot: o.slot }))
    );
  };

  const handleConfirmCatchUp = async (rec: SessionSupervision) => {
    await markSessionCatchUpDone(rec.id, catchUpDateDraft, catchUpNotesDraft);
    setCompletingCatchUpId(null);
    setCatchUpNotesDraft('');
  };

  const handleExportCSV = () => {
    if (mode === 'catchups') {
      if (filteredCatchUps.length === 0) {
        showToast('Aucune séance à rattraper à exporter.', 'warning');
        return;
      }
      downloadCatchUpsCSV(filteredCatchUps);
      showToast('Export CSV des rattrapages téléchargé.', 'success');
      return;
    }

    const rows =
      mode === 'week'
        ? filteredWeekDays.flatMap((d) => d.occurrences)
        : filteredDayOccurrences;
    if (rows.length === 0) {
      showToast('Aucune séance planifiée à exporter pour cette période.', 'warning');
      return;
    }
    const label =
      mode === 'week'
        ? `semaine_${weekDays[0]?.dateISO || selectedDateISO}`
        : selectedDateISO;
    downloadSupervisionCSV(rows, label);
    showToast('Feuille de supervision téléchargée en CSV.', 'success');
  };

  const handleDownloadWeeklyPDF = async () => {
    setIsGeneratingWeeklyPdf(true);
    try {
      const activeFilters: string[] = [];
      if (tutorFilter !== 'all') {
        const tutorName = safeTutors.find((t) => t.id === tutorFilter)?.fullName;
        if (tutorName) activeFilters.push(`Encadreur : ${tutorName}`);
      }
      if (statusFilter !== 'all') {
        activeFilters.push(
          `Statut : ${statusFilter === 'unchecked' ? 'Non contrôlées' : statusFilter}`
        );
      }
      if (search.trim()) {
        activeFilters.push(`Recherche : "${search.trim()}"`);
      }

      await downloadWeeklySupervisionPDF({
        weekDays: filteredWeekDays,
        campusName: campus,
        filterLabel: activeFilters.length > 0 ? activeFilters.join(' · ') : undefined,
        agentName: currentUser?.fullName,
      });

      const fromFr = weekDays[0]?.dateFr || '';
      const toFr = weekDays[6]?.dateFr || '';
      showToast(
        fromFr && toFr
          ? `Rapport hebdomadaire PDF (du ${fromFr} au ${toFr}) téléchargé.`
          : 'Rapport hebdomadaire PDF téléchargé.',
        'success'
      );
    } catch (error) {
      console.error('Erreur génération rapport hebdomadaire PDF:', error);
      showToast('Erreur lors de la génération du rapport PDF hebdomadaire.', 'warning');
    } finally {
      setIsGeneratingWeeklyPdf(false);
    }
  };

  const handleGoToTimetables = () => {
    if (onOpenTimetables) {
      onOpenTimetables();
    } else {
      setCurrentTab('encadreurs');
    }
  };

  const selectedDayLabel = getFrenchDayFromISO(selectedDateISO);
  const selectedDateFr = formatISODateToFrench(selectedDateISO);
  const todayISO = getTodayISO();

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {mode === 'week' ? 'Séances Prévues (Semaine)' : 'Séances Prévues (Jour)'}
            </span>
            <div className="rounded-xl bg-indigo-500/10 p-2 text-indigo-600 dark:text-indigo-400">
              <CalendarDays className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {periodStats.total}{' '}
            <span className="text-xs font-normal text-slate-500">
              séance{periodStats.total > 1 ? 's' : ''}
            </span>
          </div>
          <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
            {formatSessionHours(periodStats.totalHours)} selon l&apos;emploi du temps
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Séances « Fait »
            </span>
            <div className="rounded-xl bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {periodStats.doneCount}{' '}
            <span className="text-xs font-normal text-slate-500">
              ({periodStats.completionRate}%)
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {formatSessionHours(periodStats.doneHours)} effectuées
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              File « À rattraper »
            </span>
            <div className="rounded-xl bg-amber-500/10 p-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {pendingCatchUpsCount}{' '}
            <span className="text-xs font-normal text-slate-500">en attente</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setMode('catchups');
              setCatchUpFilter('pending');
            }}
            className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline inline-flex items-center gap-1 mt-0.5 cursor-pointer"
          >
            <span>
              {periodStats.toCatchUpCount} sur la période · Voir le registre
            </span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Non Contrôlées
            </span>
            <div className="rounded-xl bg-slate-500/10 p-2 text-slate-600 dark:text-slate-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-800 dark:text-slate-200 tabular-nums">
            {periodStats.uncheckedCount}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            En attente de pointage
          </span>
        </div>
      </div>

      {/* Graphique en secteurs : Répartition mensuelle Fait vs À rattraper */}
      <SupervisionMonthlyPieChart
        supervisions={safeSupervisions}
        tutorFilter={tutorFilter}
        tutorName={
          tutorFilter !== 'all'
            ? safeTutors.find((t) => t.id === tutorFilter)?.fullName
            : undefined
        }
      />

      {/* Mode Switcher + Date Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Sub-modes */}
          <div className="inline-flex flex-wrap rounded-xl bg-slate-100 dark:bg-slate-750 p-1 text-xs border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setMode('day')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                mode === 'day'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Contrôle du Jour</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('week')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                mode === 'week'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Vue Semaine</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('catchups')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                mode === 'catchups'
                  ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Séances à Rattraper</span>
              {pendingCatchUpsCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-500 text-white font-mono text-[10px] font-bold">
                  {pendingCatchUpsCount}
                </span>
              )}
            </button>
          </div>

          {/* Date Controls + Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {mode !== 'catchups' && (
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-1">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedDateISO((prev) =>
                      shiftISODate(prev, mode === 'week' ? -7 : -1)
                    )
                  }
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  title={mode === 'week' ? 'Semaine précédente' : 'Jour précédent'}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <input
                  type="date"
                  value={selectedDateISO}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDateISO(e.target.value);
                  }}
                  className="bg-transparent px-2 py-1 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                />

                <button
                  type="button"
                  onClick={() =>
                    setSelectedDateISO((prev) =>
                      shiftISODate(prev, mode === 'week' ? 7 : 1)
                    )
                  }
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  title={mode === 'week' ? 'Semaine suivante' : 'Jour suivant'}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                {selectedDateISO !== todayISO && (
                  <button
                    type="button"
                    onClick={() => setSelectedDateISO(todayISO)}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
                  >
                    Aujourd&apos;hui
                  </button>
                )}
              </div>
            )}

            {mode !== 'catchups' && periodStats.uncheckedCount > 0 && (
              <button
                type="button"
                onClick={handleBulkMarkDone}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Tout marquer « Fait »</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Exporter CSV</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadWeeklyPDF}
              disabled={isGeneratingWeeklyPdf}
              title={`Télécharger le rapport PDF de la semaine du ${weekDays[0]?.dateFr || ''} au ${weekDays[6]?.dateFr || ''}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {isGeneratingWeeklyPdf ? 'Génération PDF...' : 'Rapport Semaine PDF'}
              </span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-700">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher encadreur, élève, groupe, matière..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-200 placeholder-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <select
              value={tutorFilter}
              onChange={(e) => setTutorFilter(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="all">Encadreur : Tous ({safeTutors.length})</option>
              {safeTutors.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </select>

            {mode !== 'catchups' ? (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="all">Statut : Tous</option>
                <option value="unchecked">Non contrôlées</option>
                <option value="Fait">Fait</option>
                <option value="À rattraper">À rattraper</option>
              </select>
            ) : (
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCatchUpFilter('pending')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    catchUpFilter === 'pending'
                      ? 'bg-amber-500 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  À rattraper ({pendingCatchUpsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setCatchUpFilter('done')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    catchUpFilter === 'done'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Déjà rattrapées ({allCatchUpRecords.length - pendingCatchUpsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setCatchUpFilter('all')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    catchUpFilter === 'all'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Toutes ({allCatchUpRecords.length})
                </button>
              </div>
            )}
          </div>

          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {mode === 'day' && (
              <span>
                Emploi du temps du{' '}
                <strong className="text-slate-900 dark:text-white">
                  {selectedDayLabel} {selectedDateFr}
                </strong>
              </span>
            )}
            {mode === 'week' && (
              <span>
                Semaine du{' '}
                <strong className="text-slate-900 dark:text-white">
                  {weekDays[0]?.dateFr}
                </strong>{' '}
                au{' '}
                <strong className="text-slate-900 dark:text-white">
                  {weekDays[6]?.dateFr}
                </strong>
              </span>
            )}
            {mode === 'catchups' && (
              <span>
                Suivi consolidé des séances manquées et rattrapages
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Empty Timetable Onboarding Notice */}
      {totalConfiguredSlots === 0 && (
        <div className="rounded-2xl border border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/20 p-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400">
            <Calendar className="h-6 w-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Aucun créneau configuré dans les emplois du temps
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              La supervision des séances s&apos;appuie automatiquement sur les créneaux
              hebdomadaires définis dans l&apos;emploi du temps de chaque encadreur.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGoToTimetables}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
          >
            <CalendarDays className="h-4 w-4" />
            <span>Configurer les Emplois du Temps</span>
          </button>
        </div>
      )}

      {/* MODE 1: CONTRÔLE DU JOUR */}
      {mode === 'day' && totalConfiguredSlots > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-850 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Séances prévues le {selectedDayLabel} {selectedDateFr}
              </h3>
              <span className="rounded-md bg-slate-200/70 dark:bg-slate-700 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200">
                {filteredDayOccurrences.length} séance
                {filteredDayOccurrences.length > 1 ? 's' : ''}
              </span>
            </div>

            <button
              type="button"
              onClick={handleGoToTimetables}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Modifier les emplois du temps →
            </button>
          </div>

          {filteredDayOccurrences.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <Calendar className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Aucune séance prévue pour ces critères le {selectedDayLabel} {selectedDateFr}
              </p>
              <p className="text-xs text-slate-400">
                Essayez un autre jour de la semaine ou basculez vers la Vue Semaine.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-700">
              {filteredDayOccurrences.map((occ) => {
                const sup = occ.supervision;
                const isDone = sup?.supervisionStatus === 'Fait';
                const isToCatchUp = sup?.supervisionStatus === 'À rattraper';
                const isCatchUpResolved = sup?.catchUpStatus === 'Rattrapé';
                const isGroup = Boolean(occ.slot.groupId || occ.slot.groupName);
                const isEditingReason = editingReasonId === occ.supervisionId;
                const isCompletingThis = completingCatchUpId === occ.supervisionId;

                return (
                  <div
                    key={occ.supervisionId}
                    className={`p-4 transition-colors ${
                      isDone
                        ? 'bg-emerald-50/35 dark:bg-emerald-950/10'
                        : isToCatchUp && !isCatchUpResolved
                        ? 'bg-amber-50/45 dark:bg-amber-950/15'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-750/40'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Left: Time + Tutor + Student/Group + Subject */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
                        {/* Time slot */}
                        <div className="shrink-0 sm:w-32">
                          <div className="font-mono text-sm font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                            {occ.slot.startTime} – {occ.slot.endTime}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <Clock className="h-3 w-3" />
                            <span className="font-mono font-semibold">
                              {formatSessionHours(occ.durationHours)}
                            </span>
                          </div>
                          {occ.slot.location && (
                            <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5 truncate">
                              <MapPin className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{occ.slot.location}</span>
                            </div>
                          )}
                        </div>

                        {/* Tutor */}
                        <div className="flex items-center gap-2.5 sm:w-52 shrink-0 min-w-0">
                          <img
                            src={
                              occ.tutor.avatar ||
                              'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
                            }
                            alt={occ.tutor.fullName}
                            className="h-9 w-9 rounded-full object-cover ring-2 ring-indigo-500/20 shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
                              {occ.tutor.fullName}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400 block">
                              {occ.tutor.matricule}
                            </span>
                          </div>
                        </div>

                        {/* Student / Group & Subject */}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                              {isGroup && (
                                <Layers className="h-3.5 w-3.5 text-purple-500 shrink-0" />
                              )}
                              <span>{occ.slot.groupName || occ.slot.studentName}</span>
                            </span>
                            {occ.slot.studentLevel && (
                              <span className="rounded bg-slate-100 dark:bg-slate-700 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                {occ.slot.studentLevel}
                              </span>
                            )}
                            <span className="rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                              {occ.slot.subject}
                            </span>
                          </div>

                          {/* Existing supervision audit & reason */}
                          {sup && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <UserCheck className="h-3 w-3 text-slate-400" />
                                Contrôlé par <strong>{sup.agentName}</strong> ({sup.supervisedAt})
                              </span>
                              {sup.reason && (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
                                  · Motif : {sup.reason}
                                </span>
                              )}
                              {isToCatchUp && isCatchUpResolved && (
                                <span className="inline-flex items-center gap-1 rounded bg-emerald-100 dark:bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  <Check className="h-3 w-3" />
                                  Rattrapé le{' '}
                                  {sup.catchUpDate
                                    ? formatISODateToFrench(sup.catchUpDate)
                                    : sup.dateFr}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: Supervision Toggle Buttons (Fait / À rattraper) */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMarkStatus(occ, 'Fait')}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition-all cursor-pointer ${
                            isDone
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                              : 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Fait</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleMarkStatus(occ, 'À rattraper')}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition-all cursor-pointer ${
                            isToCatchUp
                              ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                              : 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700/70 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                          }`}
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>À rattraper</span>
                        </button>

                        {sup && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingReason) {
                                  setEditingReasonId(null);
                                } else {
                                  setEditingReasonId(occ.supervisionId);
                                  setReasonDraft(sup.reason || '');
                                }
                              }}
                              title="Ajouter ou modifier un motif / observation"
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-400 transition-colors cursor-pointer"
                            >
                              <MessageSquarePlus className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Motif</span>
                            </button>

                            {isToCatchUp && !isCatchUpResolved && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCompletingCatchUpId(
                                    isCompletingThis ? null : occ.supervisionId
                                  );
                                  setCatchUpDateDraft(getTodayISO());
                                  setCatchUpNotesDraft('');
                                }}
                                className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>Rattrapé</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => deleteSessionSupervision(sup.id)}
                              title="Réinitialiser le contrôle de cette séance"
                              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:border-rose-300 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Inline Reason Editor */}
                    {sup && isEditingReason && (
                      <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/70 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                            Motifs rapides :
                          </span>
                          {REASON_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => handleSaveReason(sup.id, preset)}
                              className="px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={reasonDraft}
                            onChange={(e) => setReasonDraft(e.target.value)}
                            placeholder="Saisir un motif ou une observation personnalisée..."
                            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveReason(sup.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Enregistrer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingReasonId(null)}
                            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Catch-Up Confirmation */}
                    {sup && isCompletingThis && (
                      <div className="mt-3 pt-3 border-t border-emerald-200/80 dark:border-emerald-800/50 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          Date du rattrapage :
                        </span>
                        <input
                          type="date"
                          value={catchUpDateDraft}
                          onChange={(e) => setCatchUpDateDraft(e.target.value)}
                          className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={catchUpNotesDraft}
                          onChange={(e) => setCatchUpNotesDraft(e.target.value)}
                          placeholder="Note (ex: rattrapé samedi matin)..."
                          className="flex-1 min-w-[200px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleConfirmCatchUp(sup)}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Confirmer le rattrapage</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCompletingCatchUpId(null)}
                          className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODE 2: VUE HEBDOMADAIRE (LUNDI -> DIMANCHE) */}
      {mode === 'week' && totalConfiguredSlots > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-7 gap-3">
          {filteredWeekDays.map((dayGroup) => {
            const isToday = dayGroup.dateISO === todayISO;
            const doneCount = dayGroup.occurrences.filter(
              (o) => o.supervision?.supervisionStatus === 'Fait'
            ).length;
            const catchUpCount = dayGroup.occurrences.filter(
              (o) => o.supervision?.supervisionStatus === 'À rattraper'
            ).length;

            return (
              <div
                key={dayGroup.dateISO}
                className={`rounded-2xl border flex flex-col min-h-[240px] ${
                  isToday
                    ? 'border-indigo-400 dark:border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/15'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                }`}
              >
                <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-1">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {dayGroup.dayOfWeek}
                      </span>
                      {isToday && (
                        <span className="px-1.5 py-0.2 rounded bg-indigo-600 text-[9px] font-bold text-white">
                          Auj.
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      {dayGroup.dateFr}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 text-[10px] font-mono font-bold">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                      {doneCount}/{dayGroup.occurrences.length}
                    </span>
                    {catchUpCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">
                        {catchUpCount}
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-2 space-y-2 flex-1">
                  {dayGroup.occurrences.length === 0 ? (
                    <div className="h-full flex items-center justify-center py-8 text-[11px] text-slate-400 italic text-center">
                      Aucune séance
                    </div>
                  ) : (
                    dayGroup.occurrences.map((occ) => {
                      const sup = occ.supervision;
                      const isDone = sup?.supervisionStatus === 'Fait';
                      const isToCatchUp = sup?.supervisionStatus === 'À rattraper';
                      const isGroup = Boolean(occ.slot.groupId || occ.slot.groupName);

                      return (
                        <div
                          key={occ.supervisionId}
                          className={`rounded-xl border p-2.5 text-[11px] space-y-1.5 transition-all ${
                            isDone
                              ? 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/60 dark:bg-emerald-950/20'
                              : isToCatchUp
                              ? 'border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/25'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                              {occ.slot.startTime}–{occ.slot.endTime}
                            </span>
                            <span className="text-[9px] font-mono text-slate-400">
                              {formatSessionHours(occ.durationHours)}
                            </span>
                          </div>

                          <div className="font-bold text-slate-900 dark:text-white leading-snug flex items-start gap-1">
                            {isGroup && (
                              <Layers className="h-3 w-3 text-purple-500 shrink-0 mt-0.5" />
                            )}
                            <span className="break-words">
                              {occ.slot.groupName || occ.slot.studentName}
                            </span>
                          </div>

                          <div className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
                            {occ.slot.subject} · {occ.tutor.fullName}
                          </div>

                          <div className="grid grid-cols-2 gap-1 pt-1">
                            <button
                              type="button"
                              onClick={() => handleMarkStatus(occ, 'Fait')}
                              className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                isDone
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                              }`}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Fait</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleMarkStatus(occ, 'À rattraper')}
                              className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                isToCatchUp
                                  ? 'bg-amber-500 text-white border-amber-500'
                                  : 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                              }`}
                            >
                              <AlertTriangle className="h-3 w-3" />
                              <span>Rattraper</span>
                            </button>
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
      )}

      {/* MODE 3: REGISTRE DES SÉANCES À RATTRAPER */}
      {mode === 'catchups' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-850 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Registre des Séances à Rattraper
              </h3>
              <span className="rounded-md bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[11px] font-mono font-bold text-amber-800 dark:text-amber-300">
                {filteredCatchUps.length} dossier
                {filteredCatchUps.length > 1 ? 's' : ''}
              </span>
            </div>
          </div>

          {filteredCatchUps.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <CheckCircle2 className="h-9 w-9 text-emerald-500 mx-auto opacity-85" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {catchUpFilter === 'pending'
                  ? 'Aucune séance en attente de rattrapage'
                  : 'Aucune séance enregistrée dans cette vue'}
              </p>
              <p className="text-xs text-slate-400">
                Toutes les séances marquées « À rattraper » apparaîtront ici pour suivi
                jusqu&apos;à leur exécution effective.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-100 dark:bg-slate-750 text-slate-700 dark:text-slate-200 uppercase tracking-wider text-[10px] font-semibold border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-3 px-4">Date &amp; Horaire Prévu</th>
                    <th className="py-3 px-4">Encadreur</th>
                    <th className="py-3 px-4">Élève / Groupe &amp; Matière</th>
                    <th className="py-3 px-4">Motif / Observation</th>
                    <th className="py-3 px-4 text-center">État Rattrapage</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {filteredCatchUps.map((rec) => {
                    const isResolved = rec.catchUpStatus === 'Rattrapé';
                    const isCompleting = completingCatchUpId === rec.id;

                    return (
                      <React.Fragment key={rec.id}>
                        <tr className="hover:bg-slate-50 dark:hover:bg-slate-750/50 transition-colors">
                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {rec.dayOfWeek} {rec.dateFr}
                            </span>
                            <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                              {rec.startTime}–{rec.endTime} ({formatSessionHours(rec.durationHours)})
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {rec.tutorName}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {rec.tutorMatricule || '—'}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {rec.groupName || rec.studentName}
                            </span>
                            <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                              {rec.subject}
                              {rec.studentLevel ? ` · ${rec.studentLevel}` : ''}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 max-w-xs">
                            <span className="text-xs text-slate-700 dark:text-slate-300 block">
                              {rec.reason || (
                                <span className="italic text-slate-400">Non précisé</span>
                              )}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Par {rec.agentName} ({rec.supervisedAt})
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            {isResolved ? (
                              <div className="inline-flex flex-col items-center">
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60">
                                  <Check className="h-3 w-3" />
                                  Rattrapé
                                </span>
                                {rec.catchUpDate && (
                                  <span className="text-[10px] font-mono text-slate-500 mt-0.5">
                                    le {formatISODateToFrench(rec.catchUpDate)}
                                  </span>
                                )}
                                {rec.catchUpNotes && (
                                  <span className="text-[10px] text-slate-400 italic max-w-[180px] truncate">
                                    {rec.catchUpNotes}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60">
                                <AlertTriangle className="h-3 w-3" />
                                À rattraper
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {!isResolved && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCompletingCatchUpId(isCompleting ? null : rec.id);
                                    setCatchUpDateDraft(getTodayISO());
                                    setCatchUpNotesDraft('');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                                >
                                  <Check className="h-3 w-3" />
                                  <span>Marquer Rattrapé</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => deleteSessionSupervision(rec.id)}
                                title="Réinitialiser ce signalement"
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:border-rose-300 transition-colors cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isCompleting && (
                          <tr className="bg-emerald-50/40 dark:bg-emerald-950/15">
                            <td colSpan={6} className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                  Date effective du rattrapage :
                                </span>
                                <input
                                  type="date"
                                  value={catchUpDateDraft}
                                  onChange={(e) => setCatchUpDateDraft(e.target.value)}
                                  className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                                />
                                <input
                                  type="text"
                                  value={catchUpNotesDraft}
                                  onChange={(e) => setCatchUpNotesDraft(e.target.value)}
                                  placeholder="Note de rattrapage (optionnel)..."
                                  className="flex-1 min-w-[200px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleConfirmCatchUp(rec)}
                                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Confirmer</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCompletingCatchUpId(null)}
                                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SECTION HISTORIQUE : SÉANCES PRÉCÉDEMMENT MARQUÉES « RATTRAPÉ » */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-850 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
              <History className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Historique
                </h3>
                <span className="rounded-md bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 text-[11px] font-mono font-bold text-emerald-800 dark:text-emerald-300">
                  {resolvedCatchUpHistory.length} séance
                  {resolvedCatchUpHistory.length > 1 ? 's' : ''} rattrapée
                  {resolvedCatchUpHistory.length > 1 ? 's' : ''}
                </span>
                {resolvedCatchUpHistory.length > 0 && (
                  <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400">
                    ({formatSessionHours(totalHistoryHours)})
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Liste des séances précédemment marquées comme « Rattrapé » avec leur date effective de rattrapage
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsHistoryExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <span>{isHistoryExpanded ? 'Masquer' : 'Afficher'}</span>
            {isHistoryExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {isHistoryExpanded && (
          <>
            {resolvedCatchUpHistory.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-1.5">
                <CalendarCheck className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Aucune séance rattrapée dans l&apos;historique
                </p>
                <p className="text-[11px] text-slate-400">
                  Dès qu&apos;une séance « À rattraper » est validée comme « Rattrapé », elle s&apos;affiche ici avec sa date effective.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                  <thead className="bg-slate-100 dark:bg-slate-750 text-slate-700 dark:text-slate-200 uppercase tracking-wider text-[10px] font-semibold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-3 px-4">Date effective de rattrapage</th>
                      <th className="py-3 px-4">Séance initiale prévue</th>
                      <th className="py-3 px-4">Encadreur</th>
                      <th className="py-3 px-4">Élève / Groupe &amp; Matière</th>
                      <th className="py-3 px-4">Motif initial &amp; Observations</th>
                      <th className="py-3 px-4 text-center">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                    {resolvedCatchUpHistory.map((rec) => {
                      const effectiveDateFr = rec.catchUpDate
                        ? formatISODateToFrench(rec.catchUpDate)
                        : 'Date non précisée';
                      return (
                        <tr
                          key={`history-${rec.id}`}
                          className="hover:bg-emerald-50/30 dark:hover:bg-emerald-950/10 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                              <CalendarCheck className="h-3.5 w-3.5 shrink-0" />
                              <span>{effectiveDateFr}</span>
                            </span>
                            {rec.catchUpNotes && (
                              <span className="block text-[11px] text-slate-500 dark:text-slate-400 italic mt-1">
                                {rec.catchUpNotes}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {rec.dayOfWeek} {rec.dateFr}
                            </span>
                            <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                              {rec.startTime}–{rec.endTime} ({formatSessionHours(rec.durationHours)})
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {rec.tutorName}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {rec.tutorMatricule || '—'}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {rec.groupName || rec.studentName}
                            </span>
                            <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                              {rec.subject}
                              {rec.studentLevel ? ` · ${rec.studentLevel}` : ''}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 max-w-xs">
                            <span className="text-xs text-slate-700 dark:text-slate-300 block">
                              {rec.reason || (
                                <span className="italic text-slate-400">Non précisé</span>
                              )}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Validé par {rec.agentName} ({rec.supervisedAt})
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60">
                              <Check className="h-3 w-3" />
                              Rattrapé
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
