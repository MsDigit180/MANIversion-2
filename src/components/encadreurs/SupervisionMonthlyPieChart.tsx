import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts';
import { PieChart as PieChartIcon, CheckCircle2, AlertTriangle } from 'lucide-react';
import { SessionSupervision } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatSessionHours } from '../../utils/dateUtils';
import { getTodayISO, parseISODateLocal } from '../../utils/sessionSupervisionUtils';

interface SupervisionMonthlyPieChartProps {
  supervisions: SessionSupervision[];
  tutorFilter?: string;
  tutorName?: string;
}

interface SupervisionSlice {
  key: 'Fait' | 'À rattraper';
  name: string;
  value: number;
  hours: number;
  percentage: number;
  color: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: SupervisionSlice;
  }>;
}

const SupervisionPieTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3 py-2 shadow-lg backdrop-blur-sm text-xs">
      <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
        <span
          className="h-2.5 w-2.5 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span>{item.name}</span>
      </div>
      <div className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
        <div>
          <strong className="text-slate-900 dark:text-white">{item.value}</strong> séance
          {item.value > 1 ? 's' : ''} ({item.percentage}%)
        </div>
        <div className="text-slate-500 dark:text-slate-400">
          Volume : {formatSessionHours(item.hours)}
        </div>
      </div>
    </div>
  );
};

export const SupervisionMonthlyPieChart: React.FC<SupervisionMonthlyPieChartProps> = ({
  supervisions,
  tutorFilter = 'all',
  tutorName,
}) => {
  const { theme, selectedYear } = useApp();
  const isDark = theme === 'dark';
  const [hoveredKey, setHoveredKey] = useState<'Fait' | 'À rattraper' | null>(null);

  const todayISO = getTodayISO();
  const currentMonthPrefix =
    selectedYear !== 'all'
      ? `${selectedYear}-${todayISO.slice(5, 7)}`
      : todayISO.slice(0, 7); // YYYY-MM

  const currentMonthLabel = useMemo(() => {
    const d = parseISODateLocal(`${currentMonthPrefix}-01`);
    const formatted = new Intl.DateTimeFormat('fr-FR', {
      month: 'long',
      year: 'numeric',
    }).format(d);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [currentMonthPrefix]);

  const stats = useMemo(() => {
    const monthlyRecords = (supervisions || []).filter((sup) => {
      if (!sup || !sup.dateISO) return false;
      if (!sup.dateISO.startsWith(currentMonthPrefix)) return false;
      if (tutorFilter !== 'all' && sup.tutorId !== tutorFilter) return false;
      return (
        sup.supervisionStatus === 'Fait' ||
        sup.supervisionStatus === 'À rattraper'
      );
    });

    const doneRecords = monthlyRecords.filter(
      (r) => r.supervisionStatus === 'Fait'
    );
    const catchUpRecords = monthlyRecords.filter(
      (r) => r.supervisionStatus === 'À rattraper'
    );

    const doneCount = doneRecords.length;
    const catchUpCount = catchUpRecords.length;
    const total = doneCount + catchUpCount;

    const doneHours = doneRecords.reduce((s, r) => s + (r.durationHours || 0), 0);
    const catchUpHours = catchUpRecords.reduce(
      (s, r) => s + (r.durationHours || 0),
      0
    );

    const pendingCatchUps = catchUpRecords.filter(
      (r) => r.catchUpStatus !== 'Rattrapé'
    ).length;
    const resolvedCatchUps = catchUpRecords.filter(
      (r) => r.catchUpStatus === 'Rattrapé'
    ).length;

    const donePct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const catchUpPct = total > 0 ? 100 - donePct : 0;

    const slices: SupervisionSlice[] = [];
    if (doneCount > 0) {
      slices.push({
        key: 'Fait',
        name: 'Fait',
        value: doneCount,
        hours: doneHours,
        percentage: donePct,
        color: '#10b981',
      });
    }
    if (catchUpCount > 0) {
      slices.push({
        key: 'À rattraper',
        name: 'À rattraper',
        value: catchUpCount,
        hours: catchUpHours,
        percentage: catchUpPct,
        color: '#f59e0b',
      });
    }

    return {
      total,
      doneCount,
      doneHours,
      donePct,
      catchUpCount,
      catchUpHours,
      catchUpPct,
      pendingCatchUps,
      resolvedCatchUps,
      slices,
    };
  }, [supervisions, currentMonthPrefix, tutorFilter]);

  const activeSlice = useMemo(
    () => stats.slices.find((s) => s.key === hoveredKey) || null,
    [stats.slices, hoveredKey]
  );

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 sm:p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-700/80">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-indigo-500/10 p-2 text-indigo-600 dark:text-indigo-400">
            <PieChartIcon className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Répartition des séances — {currentMonthLabel}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Comparatif mensuel des séances contrôlées (« Fait » vs « À rattraper »)
              {tutorFilter !== 'all' && tutorName ? ` · ${tutorName}` : ''}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center self-start sm:self-auto rounded-lg bg-slate-100 dark:bg-slate-700/60 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
          {stats.total} séance{stats.total > 1 ? 's' : ''} contrôlée
          {stats.total > 1 ? 's' : ''} ce mois
        </span>
      </div>

      {stats.total === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <PieChartIcon className="h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Aucune séance supervisée pour {currentMonthLabel}
            {tutorFilter !== 'all' && tutorName ? ` (${tutorName})` : ''}.
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Marquez des séances comme « Fait » ou « À rattraper » pour afficher la répartition du mois en cours.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Pie Chart Recharts */}
          <div className="lg:col-span-5 relative h-52 w-full min-w-0 flex items-center justify-center">
            <ResponsiveContainer width="100%" height={208}>
              <PieChart>
                <Pie
                  data={stats.slices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={stats.slices.length > 1 ? 4 : 0}
                  cornerRadius={5}
                  stroke={isDark ? '#1e293b' : '#ffffff'}
                  strokeWidth={2}
                  onMouseEnter={(_, index) => {
                    const item = stats.slices[index];
                    if (item) setHoveredKey(item.key);
                  }}
                  onMouseLeave={() => setHoveredKey(null)}
                >
                  {stats.slices.map((entry) => {
                    const isDimmed = hoveredKey !== null && hoveredKey !== entry.key;
                    return (
                      <Cell
                        key={entry.key}
                        fill={entry.color}
                        fillOpacity={isDimmed ? 0.35 : 1}
                        className="transition-opacity duration-150 cursor-pointer outline-none"
                      />
                    );
                  })}
                </Pie>
                <Tooltip content={<SupervisionPieTooltip />} />
              </PieChart>
            </ResponsiveContainer>

            {/* Center Label */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              <span className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {activeSlice ? `${activeSlice.percentage}%` : `${stats.donePct}%`}
              </span>
              <span className="max-w-[105px] truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {activeSlice ? activeSlice.name : 'Taux « Fait »'}
              </span>
              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                {activeSlice
                  ? `${activeSlice.value} séance${activeSlice.value > 1 ? 's' : ''}`
                  : `${stats.doneCount}/${stats.total}`}
              </span>
            </div>
          </div>

          {/* Breakdown Cards */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div
              onMouseEnter={() => setHoveredKey('Fait')}
              onMouseLeave={() => setHoveredKey(null)}
              className={`rounded-xl border p-3.5 transition-all cursor-default ${
                hoveredKey === 'Fait'
                  ? 'border-emerald-400 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 shadow-sm'
                  : 'border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-950/15'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    Séances « Fait »
                  </span>
                </div>
                <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {stats.donePct}%
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {stats.doneCount}{' '}
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    séance{stats.doneCount > 1 ? 's' : ''}
                  </span>
                </span>
                <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatSessionHours(stats.doneHours)}
                </span>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/70 dark:bg-emerald-900/50">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${stats.donePct}%` }}
                />
              </div>
            </div>

            <div
              onMouseEnter={() => setHoveredKey('À rattraper')}
              onMouseLeave={() => setHoveredKey(null)}
              className={`rounded-xl border p-3.5 transition-all cursor-default ${
                hoveredKey === 'À rattraper'
                  ? 'border-amber-400 dark:border-amber-500 bg-amber-50/75 dark:bg-amber-950/30 shadow-sm'
                  : 'border-amber-200/80 dark:border-amber-800/50 bg-amber-50/40 dark:bg-amber-950/15'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    Séances « À rattraper »
                  </span>
                </div>
                <span className="font-mono text-sm font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                  {stats.catchUpPct}%
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {stats.catchUpCount}{' '}
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    séance{stats.catchUpCount > 1 ? 's' : ''}
                  </span>
                </span>
                <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  {formatSessionHours(stats.catchUpHours)}
                </span>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-amber-200/70 dark:bg-amber-900/50">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-300"
                  style={{ width: `${stats.catchUpPct}%` }}
                />
              </div>

              {stats.catchUpCount > 0 && (
                <div className="mt-2 flex items-center justify-between text-[10px] font-medium text-amber-800/90 dark:text-amber-300/90">
                  <span>{stats.pendingCatchUps} en attente</span>
                  <span>{stats.resolvedCatchUps} rattrapée{stats.resolvedCatchUps > 1 ? 's' : ''}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
