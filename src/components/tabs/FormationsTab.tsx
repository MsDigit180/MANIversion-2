import React, { useMemo, useState } from 'react';
import {
  Presentation,
  Plus,
  Search,
  Users,
  Coins,
  Calendar,
  MapPin,
  Award,
  Download,
  Edit,
  Trash2,
  Eye,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Formation } from '../../types';
import {
  FORMATION_CATEGORIES,
  FORMATION_FORMATS,
  FORMATION_STATUSES,
  computeFormationStats,
  getFormationFormatStyle,
  getFormationStatusStyle,
} from '../../utils/formationUtils';
import { formatISODateToFrench } from '../../utils/dateUtils';
import { matchesFormationYear } from '../../utils/yearArchiveUtils';
import { downloadFormationFichePDF } from '../../utils/pdfExportUtils';
import { FormationDetailModal } from '../modals/FormationDetailModal';
import { ConfirmDeleteModal } from '../modals/ConfirmDeleteModal';

export const FormationsTab: React.FC = () => {
  const {
    formations,
    formationEnrollments,
    openFormationModal,
    deleteFormation,
    campus,
    currentUser,
    showToast,
    selectedYear,
  } = useApp();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [formatFilter, setFormatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selectedFormation, setSelectedFormation] = useState<Formation | null>(null);
  const [formationToDelete, setFormationToDelete] = useState<Formation | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const safeFormations = useMemo(
    () =>
      selectedYear === 'all'
        ? formations || []
        : (formations || []).filter((f) => matchesFormationYear(f, selectedYear)),
    [formations, selectedYear]
  );
  const safeEnrollments = formationEnrollments || [];

  const allStats = useMemo(
    () =>
      safeFormations
        .map((f) => computeFormationStats(f, safeEnrollments))
        .sort((a, b) => (b.formation.startDate || '').localeCompare(a.formation.startDate || '')),
    [safeFormations, safeEnrollments]
  );

  // Global KPIs
  const totalFormationsCount = allStats.length;
  const activeFormationsCount = allStats.filter(
    (s) => s.formation.status === 'Inscriptions ouvertes' || s.formation.status === 'En cours'
  ).length;
  const totalParticipants = allStats.reduce((sum, s) => sum + s.enrolledCount, 0);
  const totalCapacity = allStats.reduce((sum, s) => sum + (s.formation.maxCapacity || 0), 0);
  const totalCollected = allStats.reduce((sum, s) => sum + s.collectedRevenue, 0);
  const totalExpected = allStats.reduce((sum, s) => sum + s.expectedRevenue, 0);
  const totalRemaining = allStats.reduce((sum, s) => sum + s.remainingRevenue, 0);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(FORMATION_CATEGORIES);
    safeFormations.forEach((f) => f.category && set.add(f.category));
    return Array.from(set);
  }, [safeFormations]);

  const filteredStats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allStats.filter((st) => {
      const f = st.formation;
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (formatFilter !== 'all' && f.format !== formatFilter) return false;
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;

      if (!q) return true;
      return (
        f.code.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.instructorName.toLowerCase().includes(q) ||
        f.targetAudience.toLowerCase().includes(q) ||
        (f.location || '').toLowerCase().includes(q)
      );
    });
  }, [allStats, categoryFilter, formatFilter, statusFilter, search]);

  return (
    <div className="space-y-6">
      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          onClick={() => setStatusFilter('all')}
          className={`rounded-2xl border p-4 cursor-pointer transition-all ${
            statusFilter === 'all'
              ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-500/20 shadow-sm'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Formations Uniques
            </span>
            <Presentation className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white">
            {totalFormationsCount}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {activeFormationsCount} ouverte{activeFormationsCount > 1 ? 's' : ''} / en cours
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Participants Inscrits
            </span>
            <Users className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-sky-600 dark:text-sky-400">
            {totalParticipants}{' '}
            <span className="text-sm font-normal text-slate-400">/ {totalCapacity}</span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Remplissage global :{' '}
            {totalCapacity > 0 ? Math.round((totalParticipants / totalCapacity) * 100) : 0}%
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Recettes Encaissées
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 font-mono text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {totalCollected.toLocaleString('fr-FR')} F
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Sur {totalExpected.toLocaleString('fr-FR')} F engagés
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Reste à Recouvrer
            </span>
            <Coins className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 font-mono text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400">
            {totalRemaining.toLocaleString('fr-FR')} F
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Soldes participants en attente
          </span>
        </div>
      </div>

      {/* Action Bar & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[230px] max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher formation, code, formateur, public..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-10 pr-4 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-indigo-500 focus:outline-none shadow-xs"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">Toutes catégories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">Tous formats</option>
            {FORMATION_FORMATS.map((fmt) => (
              <option key={fmt} value={fmt}>
                {fmt}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">Tous statuts</option>
            {FORMATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => openFormationModal()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Organiser une Formation</span>
        </button>
      </div>

      {/* Formations Cards Grid */}
      {safeFormations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-14 text-center space-y-3">
          <Presentation className="h-10 w-10 text-indigo-400 mx-auto opacity-75" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Aucune formation organisée pour le moment
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
              Créez votre première formation unique avec son propre tarif, ses dates, son formateur, sa capacité d&apos;accueil, son programme détaillé et ses attestations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openFormationModal()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Créer la 1ère Formation</span>
          </button>
        </div>
      ) : filteredStats.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-12 text-center text-xs text-slate-500">
          Aucune formation ne correspond aux filtres sélectionnés.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredStats.map((st) => {
            const f = st.formation;
            const statusStyle = getFormationStatusStyle(f.status);
            const formatStyle = getFormationFormatStyle(f.format);

            return (
              <div
                key={f.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-600 transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Top metadata row & Pricing */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {f.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{f.category}</span>
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1 line-clamp-2">
                        {f.title}
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                        {st.totalUnitPrice.toLocaleString('fr-FR')} F
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {f.registrationFee
                          ? `${f.fee.toLocaleString()} + ${f.registrationFee.toLocaleString()} F`
                          : 'Tarif unique'}
                      </div>
                    </div>
                  </div>

                  {/* Status & Format */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                      {f.status}
                    </span>

                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${formatStyle}`}
                    >
                      {f.format}
                    </span>

                    {f.certificateDelivered && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 ml-1">
                        <Award className="h-3 w-3" />
                        Attestation
                      </span>
                    )}
                  </div>

                  {/* Key Characteristics */}
                  <div className="space-y-1.5 text-[11.5px] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">
                        {formatISODateToFrench(f.startDate)} → {formatISODateToFrench(f.endDate)}
                      </span>
                      <span className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {f.durationHours}h
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span className="truncate">{f.location || 'Centre Cabinet MANI'}</span>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Formateur : <strong className="text-slate-700 dark:text-slate-200">{f.instructorName}</strong> · {f.targetAudience}
                    </div>
                  </div>

                  {/* Capacity & Financial Progress */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        Places : <strong className="font-mono text-slate-800 dark:text-slate-100">{st.enrolledCount}/{f.maxCapacity}</strong>
                      </span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {st.collectedRevenue.toLocaleString('fr-FR')} F encaissés
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          st.fillRate >= 100
                            ? 'bg-rose-500'
                            : st.fillRate >= 75
                            ? 'bg-amber-500'
                            : 'bg-indigo-600'
                        }`}
                        style={{ width: `${st.fillRate}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-700/60">
                  <button
                    type="button"
                    onClick={() => setSelectedFormation(f)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Gérer &amp; Inscrire ({st.enrolledCount})</span>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await downloadFormationFichePDF({
                          formation: f,
                          enrollments: st.enrollments,
                          campusName: campus,
                          agentName: currentUser?.fullName,
                        });
                        showToast(`Fiche PDF téléchargée pour ${f.code}.`, 'success');
                      }}
                      title="Télécharger la fiche officielle PDF"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => openFormationModal(f)}
                      title="Modifier cette formation"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Edit className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormationToDelete(f)}
                      title="Supprimer cette formation"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail & Participants Modal */}
      <FormationDetailModal
        formation={selectedFormation}
        onClose={() => setSelectedFormation(null)}
      />

      {/* Delete Confirmation */}
      <ConfirmDeleteModal
        isOpen={!!formationToDelete}
        title="Supprimer cette formation ?"
        message={
          formationToDelete
            ? `Voulez-vous supprimer définitivement la formation "${formationToDelete.title}" (${formationToDelete.code}) ainsi que ses inscriptions liées ?`
            : ''
        }
        isDeleting={isDeleting}
        onClose={() => setFormationToDelete(null)}
        onConfirm={async () => {
          if (!formationToDelete) return;
          setIsDeleting(true);
          try {
            await deleteFormation(formationToDelete.id);
            setFormationToDelete(null);
          } finally {
            setIsDeleting(false);
          }
        }}
      />
    </div>
  );
};
