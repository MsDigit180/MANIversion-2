import React, { useMemo, useState } from 'react';
import { Presentation, Plus, ArrowUpRight, Calendar, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Formation } from '../../types';
import { computeFormationsDashboardSummary } from '../../utils/formationUtils';
import { formatISODateToFrench } from '../../utils/dateUtils';
import { matchesFormationYear } from '../../utils/yearArchiveUtils';
import { FormationDetailModal } from '../modals/FormationDetailModal';

export const FormationsSummaryWidget: React.FC = () => {
  const {
    formations,
    formationEnrollments,
    selectedYear,
    setCurrentTab,
    openFormationModal,
  } = useApp();

  const [selectedFormation, setSelectedFormation] = useState<Formation | null>(null);

  const yearFormations = useMemo(
    () =>
      selectedYear === 'all'
        ? formations || []
        : (formations || []).filter((f) => matchesFormationYear(f, selectedYear)),
    [formations, selectedYear]
  );

  const summary = useMemo(
    () => computeFormationsDashboardSummary(yearFormations, formationEnrollments || []),
    [yearFormations, formationEnrollments]
  );

  const nextUpcoming = summary.upcomingSessions.slice(0, 3);

  const fillBarColor =
    summary.upcomingFillRate >= 80
      ? 'bg-emerald-500'
      : summary.upcomingFillRate >= 40
      ? 'bg-cyan-500'
      : 'bg-indigo-500';

  return (
    <>
      <section
        aria-label="Synthèse des formations actives et remplissage à venir"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 shadow-sm"
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-50 dark:bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
              <Presentation className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                Synthèse des Formations &amp; Sessions à Venir
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Suivi des formations actives et taux de remplissage global des prochaines sessions
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openFormationModal()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Organiser</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentTab('formations')}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <span>Catalogue</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 3-Column Metrics & Upcoming Sessions */}
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-0 lg:divide-x divide-slate-100 dark:divide-slate-800">
          {/* Column 1: Formations Actives */}
          <div className="lg:col-span-3 lg:pr-6 flex flex-col justify-between">
            <div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Formations actives
              </span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  {summary.activeFormationsCount}
                </span>
                <span className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                  {summary.activeFormationsCount <= 1 ? 'session active' : 'sessions actives'}
                </span>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {summary.openCount} ouverte{summary.openCount > 1 ? 's' : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                  {summary.ongoingCount} en cours
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {summary.plannedCount} planifiée{summary.plannedCount > 1 ? 's' : ''}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Sur {summary.totalFormationsCount} formation{summary.totalFormationsCount > 1 ? 's' : ''} au catalogue
              </p>
            </div>
          </div>

          {/* Column 2: Taux de Remplissage Global des Sessions à Venir */}
          <div className="lg:col-span-4 lg:px-6 pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Taux de remplissage à venir
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {summary.upcomingSessionsCount} session{summary.upcomingSessionsCount > 1 ? 's' : ''} à venir
                </span>
              </div>

              <div className="mt-2 flex items-baseline justify-between gap-3">
                <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  {summary.upcomingFillRate}%
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  {summary.upcomingEnrolledSeats} / {summary.upcomingTotalCapacity} places
                </span>
              </div>

              {/* Fill Progress Bar */}
              <div
                className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                role="progressbar"
                aria-valuenow={summary.upcomingFillRate}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Taux de remplissage global des sessions de formation à venir"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${fillBarColor}`}
                  style={{ width: `${summary.upcomingFillRate}%` }}
                />
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                {summary.upcomingRemainingSeats} place{summary.upcomingRemainingSeats > 1 ? 's' : ''} restante{summary.upcomingRemainingSeats > 1 ? 's' : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {summary.upcomingCollectedRevenue.toLocaleString('fr-FR')} F encaissés
              </span>
            </div>
          </div>

          {/* Column 3: Prochaines Sessions à Venir */}
          <div className="lg:col-span-5 lg:pl-6 pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Prochaines sessions programmées
              </span>
              {summary.upcomingSessionsCount > 3 && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('formations')}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  +{summary.upcomingSessionsCount - 3} autre{summary.upcomingSessionsCount - 3 > 1 ? 's' : ''}
                </button>
              )}
            </div>

            {nextUpcoming.length === 0 ? (
              <div className="py-3 text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
                <p>Aucune session de formation à venir pour le moment.</p>
                <button
                  type="button"
                  onClick={() => openFormationModal()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  <span>Organiser une formation</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {nextUpcoming.map((st) => {
                  const f = st.formation;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedFormation(f)}
                      className="w-full py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-lg px-1.5 -mx-1.5 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {f.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono text-slate-600 dark:text-slate-300">{f.code}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-slate-400" />
                            {formatISODateToFrench(f.startDate)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{f.format}</span>
                        </div>
                      </div>

                      <div className="shrink-0 w-24 text-right">
                        <div className="text-[11px] font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                          {st.enrolledCount}/{f.maxCapacity} <span className="text-slate-400 font-normal">({st.fillRate}%)</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              st.fillRate >= 80
                                ? 'bg-emerald-500'
                                : st.fillRate >= 40
                                ? 'bg-cyan-500'
                                : 'bg-indigo-500'
                            }`}
                            style={{ width: `${st.fillRate}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <FormationDetailModal
        formation={selectedFormation}
        onClose={() => setSelectedFormation(null)}
      />
    </>
  );
};
