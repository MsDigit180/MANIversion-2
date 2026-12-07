import React from 'react';
import { Calendar, Archive, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { TimePeriod } from '../../types';

const PERIOD_OPTIONS: Array<{ value: TimePeriod; label: string }> = [
  { value: 'today', label: "Aujourd'hui" },
  { value: 'week', label: 'Semaine' },
  { value: 'month', label: 'Ce mois' },
  { value: 'term', label: 'Trimestre' },
  { value: 'year', label: 'Année' },
];

export const PeriodYearSelector: React.FC = () => {
  const {
    timePeriod,
    setTimePeriod,
    selectedYear,
    setSelectedYear,
    availableArchiveYears,
  } = useApp();

  const isArchiveActive = selectedYear !== 'all';

  return (
    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 border-l border-slate-200 dark:border-slate-700 pl-2.5 shrink-0">
      {/* Period Selector: Segmented buttons on md+ */}
      <div className="hidden md:inline-flex rounded-xl bg-slate-100 dark:bg-slate-700/80 p-0.5 text-xs">
        {PERIOD_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setTimePeriod(opt.value)}
            className={`rounded-lg px-2 py-1 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              timePeriod === opt.value
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Compact Period Selector for < md */}
      <select
        aria-label="Sélectionner la période"
        value={timePeriod}
        onChange={(e) => setTimePeriod(e.target.value as TimePeriod)}
        className="md:hidden h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
      >
        {PERIOD_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {/* Year Archive Selector Component (2024, 2025, 2026...) */}
      <div
        className={`flex h-8 items-center gap-1 rounded-xl border px-2 text-xs transition-colors shrink-0 ${
          isArchiveActive
            ? 'border-amber-400/80 dark:border-amber-500/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 shadow-xs'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 text-slate-700 dark:text-slate-200'
        }`}
        title="Consulter les archives annuelles des données financières et pédagogiques"
      >
        {isArchiveActive ? (
          <Archive className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
        ) : (
          <Calendar className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
        )}
        <span className="hidden xl:inline text-[11px] font-semibold opacity-80">
          Année :
        </span>
        <select
          aria-label="Sélectionner l'année d'archive"
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
          className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer pr-0.5"
        >
          <option
            value="all"
            className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
          >
            Toutes années
          </option>
          {availableArchiveYears.map((yr) => (
            <option
              key={yr}
              value={yr}
              className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              {yr}
            </option>
          ))}
        </select>
        {isArchiveActive && (
          <button
            type="button"
            onClick={() => setSelectedYear('all')}
            aria-label="Afficher toutes les années"
            title="Revenir à toutes les années"
            className="ml-0.5 rounded-md p-0.5 text-amber-700 dark:text-amber-300 hover:bg-amber-200/60 dark:hover:bg-amber-800/50 transition-colors cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
};
