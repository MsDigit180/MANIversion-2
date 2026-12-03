import React, { useMemo, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Legend,
} from 'recharts';
import { TrendingUp, TrendingDown, LineChart as LineChartIcon, Plus } from 'lucide-react';
import { PedagogicalFollowUp, Student } from '../../types';
import { formatISODateToFrench } from '../../utils/dateUtils';

interface AcademicPerformanceLineChartProps {
  followUps: PedagogicalFollowUp[];
  students: Student[];
  filteredStudentIds?: Set<string>;
  onAddEvaluation?: (student?: Student) => void;
}

type GroupByMode = 'date' | 'period';
type SeriesMode = 'global' | 'cycle' | 'subject';

interface ChartPoint {
  key: string;
  label: string;
  sortKey: string;
  moyenne: number | null;
  min?: number;
  max?: number;
  count: number;
  // Optional breakdowns
  Primaire?: number;
  Collège?: number;
  Lycée?: number;
  // Individual student details when a student is selected
  studentScore?: number;
  subjectLabel?: string;
  masteryLabel?: string;
  tutorLabel?: string;
  // Dynamic subject keys
  [dynamicKey: string]: string | number | undefined | null;
}

const SUBJECT_LINE_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9'];

const CYCLE_META: Array<{ key: 'Primaire' | 'Collège' | 'Lycée'; color: string }> = [
  { key: 'Primaire', color: '#0ea5e9' },
  { key: 'Collège', color: '#6366f1' },
  { key: 'Lycée', color: '#10b981' },
];

function resolveStudentCycle(stu?: Student): 'Primaire' | 'Collège' | 'Lycée' | null {
  if (!stu) return null;
  const stream = String(stu.stream || '');
  if (stream === 'Primaire' || stream === 'Collège' || stream === 'Lycée') {
    return stream;
  }
  const lvl = (stu.level || '').toLowerCase();
  if (/cm|ce|cp|ci/.test(lvl)) return 'Primaire';
  if (/3ème|4ème|5ème|6ème|bepc/.test(lvl)) return 'Collège';
  if (/terminale|première|seconde|bac/.test(lvl)) return 'Lycée';
  return null;
}

function normalizeTo20(score: number, maxScore?: number): number {
  const max = maxScore && maxScore > 0 ? maxScore : 20;
  return Math.round(((score * 20) / max) * 10) / 10;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
    payload?: ChartPoint;
  }>;
  selectedStudentName?: string;
}

const PerformanceTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  selectedStudentName,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/95 px-3.5 py-2.5 shadow-xl text-xs text-slate-100 min-w-[180px]">
      <div className="font-bold text-white border-b border-slate-700/80 pb-1 mb-1.5 flex items-center justify-between gap-3">
        <span>{point.label}</span>
        <span className="text-[10px] font-normal text-slate-400">
          {point.count} éval{point.count > 1 ? 's' : ''}.
        </span>
      </div>

      {selectedStudentName && point.subjectLabel && (
        <div className="text-[11px] text-indigo-300 font-medium mb-1">
          {point.subjectLabel}
          {point.masteryLabel ? ` · ${point.masteryLabel}` : ''}
        </div>
      )}

      <div className="space-y-1">
        {payload.map((entry) => {
          if (typeof entry.value !== 'number') return null;
          return (
            <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-300 text-[11px]">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || '#6366f1' }}
                />
                <span className="truncate max-w-[130px]">{entry.name}</span>
              </span>
              <span className="font-mono font-bold text-white tabular-nums">
                {entry.value.toFixed(1)}/20
              </span>
            </div>
          );
        })}
      </div>

      {typeof point.min === 'number' && typeof point.max === 'number' && point.count > 1 && (
        <div className="mt-1.5 pt-1 border-t border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
          <span>Min : {point.min.toFixed(1)}/20</span>
          <span>Max : {point.max.toFixed(1)}/20</span>
        </div>
      )}
    </div>
  );
};

export const AcademicPerformanceLineChart: React.FC<AcademicPerformanceLineChartProps> = ({
  followUps,
  students,
  filteredStudentIds,
  onAddEvaluation,
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState<string>('all');
  const [groupBy, setGroupBy] = useState<GroupByMode>('date');
  const [seriesMode, setSeriesMode] = useState<SeriesMode>('global');
  const [showMinMax, setShowMinMax] = useState<boolean>(false);

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  // All scored follow-ups matching the tab's filters
  const scopedScoredFollowUps = useMemo(() => {
    return (followUps || [])
      .filter((f) => {
        if (typeof f.score !== 'number' || Number.isNaN(f.score)) return false;
        if (filteredStudentIds && !filteredStudentIds.has(f.studentId)) return false;
        return true;
      })
      .sort((a, b) => (a.dateISO || '').localeCompare(b.dateISO || ''));
  }, [followUps, filteredStudentIds]);

  // Students who have at least one scored evaluation in scope (for quick drilldown)
  const studentsWithScores = useMemo(() => {
    const counts = new Map<string, { student: Student; count: number }>();
    for (const f of scopedScoredFollowUps) {
      const stu = studentMap.get(f.studentId);
      if (!stu) continue;
      const existing = counts.get(stu.id);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(stu.id, { student: stu, count: 1 });
      }
    }
    return Array.from(counts.values()).sort((a, b) =>
      (a.student.fullName || '').localeCompare(b.student.fullName || '')
    );
  }, [scopedScoredFollowUps, studentMap]);

  // Ensure selectedStudentId remains valid when filters change
  const activeSelectedStudent = useMemo(() => {
    if (selectedStudentId === 'all') return null;
    return studentsWithScores.find((s) => s.student.id === selectedStudentId)?.student || null;
  }, [selectedStudentId, studentsWithScores]);

  // Top 4 evaluated subjects in scope (for subject comparison mode)
  const topSubjects = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of scopedScoredFollowUps) {
      const subj = (f.subject || '').trim();
      if (!subj || subj === 'Bilan Général' || subj === 'Toutes matières') continue;
      counts.set(subj, (counts.get(subj) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name);
  }, [scopedScoredFollowUps]);

  // Build chronological chart points
  const chartData = useMemo<ChartPoint[]>(() => {
    const source = activeSelectedStudent
      ? scopedScoredFollowUps.filter((f) => f.studentId === activeSelectedStudent.id)
      : scopedScoredFollowUps;

    if (source.length === 0) return [];

    // When a specific student is selected and groupBy === 'date', plot each evaluation chronologically
    if (activeSelectedStudent && groupBy === 'date') {
      // Also build cohort average by dateISO for reference comparison
      const cohortByDate = new Map<string, number[]>();
      for (const f of scopedScoredFollowUps) {
        const key = f.dateISO || '';
        const arr = cohortByDate.get(key) || [];
        arr.push(normalizeTo20(f.score!, f.maxScore));
        cohortByDate.set(key, arr);
      }

      return source.map((f, idx) => {
        const note = normalizeTo20(f.score!, f.maxScore);
        const cohortScores = cohortByDate.get(f.dateISO || '') || [];
        const cohortAvg =
          cohortScores.length > 1
            ? Math.round((cohortScores.reduce((a, b) => a + b, 0) / cohortScores.length) * 10) / 10
            : null;

        const baseDateLabel = f.dateFr || formatISODateToFrench(f.dateISO);
        const sameDateBefore = source
          .slice(0, idx)
          .some((prev) => (prev.dateFr || prev.dateISO) === (f.dateFr || f.dateISO));

        return {
          key: f.id,
          label: sameDateBefore ? `${baseDateLabel} (${f.subject.slice(0, 4)}.)` : baseDateLabel,
          sortKey: f.dateISO || '',
          moyenne: cohortAvg,
          studentScore: note,
          count: 1,
          subjectLabel: f.subject,
          masteryLabel: f.masteryLevel,
          tutorLabel: f.tutorName,
        };
      });
    }

    // Group chronologically by dateISO or periodLabel
    const bucketMap = new Map<
      string,
      {
        label: string;
        sortKey: string;
        entries: PedagogicalFollowUp[];
      }
    >();

    for (const f of source) {
      const key =
        groupBy === 'period'
          ? (f.periodLabel || 'Période non précisée').trim()
          : f.dateISO || f.dateFr || 'Date inconnue';
      const label =
        groupBy === 'period'
          ? (f.periodLabel || 'Non précisée').trim()
          : f.dateFr || formatISODateToFrench(f.dateISO);

      const existing = bucketMap.get(key);
      if (existing) {
        existing.entries.push(f);
        if ((f.dateISO || '') < existing.sortKey) {
          existing.sortKey = f.dateISO || '';
        }
      } else {
        bucketMap.set(key, {
          label,
          sortKey: f.dateISO || '',
          entries: [f],
        });
      }
    }

    return Array.from(bucketMap.entries())
      .sort((a, b) => a[1].sortKey.localeCompare(b[1].sortKey))
      .map(([key, bucket]) => {
        const scores = bucket.entries.map((e) => normalizeTo20(e.score!, e.maxScore));
        const avg = Math.round((scores.reduce((s, v) => s + v, 0) / scores.length) * 10) / 10;
        const min = Math.min(...scores);
        const max = Math.max(...scores);

        const point: ChartPoint = {
          key,
          label: bucket.label,
          sortKey: bucket.sortKey,
          moyenne: activeSelectedStudent ? null : avg,
          studentScore: activeSelectedStudent ? avg : undefined,
          min,
          max,
          count: scores.length,
        };

        // Cycle averages
        for (const cy of CYCLE_META) {
          const cyScores = bucket.entries
            .filter((e) => resolveStudentCycle(studentMap.get(e.studentId)) === cy.key)
            .map((e) => normalizeTo20(e.score!, e.maxScore));
          if (cyScores.length > 0) {
            point[cy.key] =
              Math.round((cyScores.reduce((s, v) => s + v, 0) / cyScores.length) * 10) / 10;
          }
        }

        // Top subject averages
        for (const subj of topSubjects) {
          const subjScores = bucket.entries
            .filter((e) => (e.subject || '').trim().toLowerCase() === subj.toLowerCase())
            .map((e) => normalizeTo20(e.score!, e.maxScore));
          if (subjScores.length > 0) {
            point[subj] =
              Math.round((subjScores.reduce((s, v) => s + v, 0) / subjScores.length) * 10) / 10;
          }
        }

        return point;
      });
  }, [activeSelectedStudent, scopedScoredFollowUps, groupBy, studentMap, topSubjects]);

  // Available cycles present in current chart data
  const activeCyclesInChart = useMemo(
    () =>
      CYCLE_META.filter((cy) =>
        chartData.some((pt) => typeof pt[cy.key] === 'number')
      ),
    [chartData]
  );

  // Progression delta between first & latest data point (or last two points)
  const performanceTrend = useMemo(() => {
    const valKey = activeSelectedStudent ? 'studentScore' : 'moyenne';
    const valid = chartData.filter((d) => typeof d[valKey] === 'number');
    if (valid.length === 0) return { latest: null, delta: null };
    const latest = valid[valid.length - 1][valKey] as number;
    if (valid.length < 2) return { latest, delta: null };
    const prev = valid[valid.length - 2][valKey] as number;
    return {
      latest,
      delta: Math.round((latest - prev) * 10) / 10,
    };
  }, [chartData, activeSelectedStudent]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-xs flex flex-col justify-between">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <LineChartIcon className="h-3.5 w-3.5 text-indigo-500" />
              <span>Évolution des Performances Scolaires (/20)</span>
            </h3>

            {performanceTrend.latest !== null && (
              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                Dernier point : {performanceTrend.latest.toFixed(1)}/20
              </span>
            )}

            {performanceTrend.delta !== null && performanceTrend.delta !== 0 && (
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${
                  performanceTrend.delta > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {performanceTrend.delta > 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {performanceTrend.delta > 0
                  ? `+${performanceTrend.delta.toFixed(1)}`
                  : performanceTrend.delta.toFixed(1)}{' '}
                pts
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {activeSelectedStudent
              ? `Trajectoire individuelle de ${activeSelectedStudent.fullName} (${activeSelectedStudent.level})`
              : `Moyenne chronologique des évaluations notées (${scopedScoredFollowUps.length} note${scopedScoredFollowUps.length > 1 ? 's' : ''})`}
          </p>
        </div>

        {/* Interactive Chart Controls */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <select
            value={activeSelectedStudent ? activeSelectedStudent.id : 'all'}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            aria-label="Filtrer la courbe par élève"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 max-w-[180px] cursor-pointer"
          >
            <option value="all">Tous les élèves (Cohorte)</option>
            {studentsWithScores.map(({ student: stu, count }) => (
              <option key={stu.id} value={stu.id}>
                {stu.fullName} ({count})
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-700 p-0.5">
            <button
              type="button"
              onClick={() => setGroupBy('date')}
              className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                groupBy === 'date'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Par date
            </button>
            <button
              type="button"
              onClick={() => setGroupBy('period')}
              className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                groupBy === 'period'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Par période
            </button>
          </div>

          {!activeSelectedStudent && scopedScoredFollowUps.length > 0 && (
            <select
              value={seriesMode}
              onChange={(e) => setSeriesMode(e.target.value as SeriesMode)}
              aria-label="Mode d'affichage des courbes"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="global">Courbe : Moyenne globale</option>
              <option value="cycle">Courbe : Par cycle</option>
              {topSubjects.length > 0 && (
                <option value="subject">Courbe : Par matière</option>
              )}
            </select>
          )}

          {!activeSelectedStudent && seriesMode === 'global' && chartData.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMinMax((prev) => !prev)}
              className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                showMinMax
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Min / Max
            </button>
          )}
        </div>
      </div>

      {/* LineChart Canvas or Empty State */}
      {chartData.length === 0 ? (
        <div className="h-44 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 flex flex-col items-center justify-center text-center px-4">
          <LineChartIcon className="h-7 w-7 text-indigo-400 opacity-70 mb-1.5" />
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Aucune note enregistrée sur cette sélection
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-md">
            Saisissez une fiche de suivi avec une note sur 20 pour visualiser la courbe de progression scolaire.
          </p>
          {onAddEvaluation && students.length > 0 && (
            <button
              type="button"
              onClick={() => onAddEvaluation(activeSelectedStudent || undefined)}
              className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Enregistrer une évaluation notée</span>
            </button>
          )}
        </div>
      ) : (
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 16, left: -16, bottom: 2 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10 }}
                stroke="#94a3b8"
                tickMargin={6}
              />
              <YAxis
                domain={[0, 20]}
                ticks={[0, 5, 10, 15, 20]}
                tick={{ fontSize: 10 }}
                stroke="#94a3b8"
              />
              <ReferenceLine
                y={10}
                stroke="#10b981"
                strokeDasharray="4 4"
                strokeOpacity={0.65}
                label={{
                  value: 'Seuil 10/20',
                  position: 'insideTopRight',
                  fill: '#10b981',
                  fontSize: 9,
                }}
              />
              <Tooltip
                content={
                  <PerformanceTooltip
                    selectedStudentName={activeSelectedStudent?.fullName}
                  />
                }
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '4px' }} />

              {activeSelectedStudent ? (
                <>
                  <Line
                    type="monotone"
                    dataKey="studentScore"
                    name={`Note ${activeSelectedStudent.fullName.split(' ')[0]}`}
                    stroke="#6366f1"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#6366f1', strokeWidth: 2, stroke: '#ffffff' }}
                    activeDot={{ r: 6 }}
                    connectNulls
                  />
                  {chartData.some((p) => typeof p.moyenne === 'number') && (
                    <Line
                      type="monotone"
                      dataKey="moyenne"
                      name="Moyenne Cohorte"
                      stroke="#94a3b8"
                      strokeWidth={1.75}
                      strokeDasharray="4 4"
                      dot={{ r: 2.5 }}
                      connectNulls
                    />
                  )}
                </>
              ) : seriesMode === 'cycle' && activeCyclesInChart.length > 0 ? (
                activeCyclesInChart.map((cy) => (
                  <Line
                    key={cy.key}
                    type="monotone"
                    dataKey={cy.key}
                    name={cy.key}
                    stroke={cy.color}
                    strokeWidth={2.25}
                    dot={{ r: 3.5 }}
                    activeDot={{ r: 5.5 }}
                    connectNulls
                  />
                ))
              ) : seriesMode === 'subject' && topSubjects.length > 0 ? (
                topSubjects.map((subj, idx) => (
                  <Line
                    key={subj}
                    type="monotone"
                    dataKey={subj}
                    name={subj}
                    stroke={SUBJECT_LINE_COLORS[idx % SUBJECT_LINE_COLORS.length]}
                    strokeWidth={2.2}
                    dot={{ r: 3.5 }}
                    activeDot={{ r: 5.5 }}
                    connectNulls
                  />
                ))
              ) : (
                <>
                  <Line
                    type="monotone"
                    dataKey="moyenne"
                    name="Moyenne (/20)"
                    stroke="#6366f1"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#6366f1', strokeWidth: 2, stroke: '#ffffff' }}
                    activeDot={{ r: 6 }}
                    connectNulls
                  />
                  {showMinMax && (
                    <>
                      <Line
                        type="monotone"
                        dataKey="max"
                        name="Note Max"
                        stroke="#10b981"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        dot={{ r: 2.5 }}
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey="min"
                        name="Note Min"
                        stroke="#f59e0b"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        dot={{ r: 2.5 }}
                        connectNulls
                      />
                    </>
                  )}
                </>
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};
