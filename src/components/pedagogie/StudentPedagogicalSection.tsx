import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Download,
  Edit,
  Trash2,
  PhoneCall,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Target,
  ClipboardCheck,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { PedagogicalFollowUp, Student } from '../../types';
import { useApp } from '../../context/AppContext';
import {
  computeStudentPedagogicalSummary,
  getFollowUpTypeBadgeStyle,
  getMasteryBadgeStyle,
} from '../../utils/pedagogicalUtils';
import { downloadStudentPedagogicalReportPDF } from '../../utils/pdfExportUtils';
import { formatSessionHours } from '../../utils/dateUtils';
import { ConfirmDeleteModal } from '../modals/ConfirmDeleteModal';

interface StudentPedagogicalSectionProps {
  student: Student;
}

export const StudentPedagogicalSection: React.FC<StudentPedagogicalSectionProps> = ({
  student,
}) => {
  const {
    pedagogicalFollowUps,
    sessionSupervisions,
    tutors,
    openFollowUpModal,
    deletePedagogicalFollowUp,
    togglePedagogicalParentNotified,
    campus,
    currentUser,
    showToast,
  } = useApp();

  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [followUpToDelete, setFollowUpToDelete] = useState<PedagogicalFollowUp | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const summary = useMemo(
    () =>
      computeStudentPedagogicalSummary(
        student,
        pedagogicalFollowUps || [],
        sessionSupervisions || [],
        tutors || []
      ),
    [student, pedagogicalFollowUps, sessionSupervisions, tutors]
  );

  const chartData = useMemo(() => {
    const scored = [...summary.followUps]
      .filter((f) => typeof f.score === 'number' && !Number.isNaN(f.score))
      .sort((a, b) => (a.dateISO || '').localeCompare(b.dateISO || ''));
    return scored.map((f) => ({
      date: f.dateFr || f.dateISO,
      subject: f.subject,
      mastery: f.masteryLevel,
      note: Math.round((((f.score ?? 0) * 20) / (f.maxScore || 20)) * 10) / 10,
    }));
  }, [summary.followUps]);

  const filteredFollowUps = useMemo(() => {
    if (subjectFilter === 'all') return summary.followUps;
    return summary.followUps.filter(
      (f) => f.subject.trim().toLowerCase() === subjectFilter.toLowerCase()
    );
  }, [summary.followUps, subjectFilter]);

  const distinctSubjects = useMemo(() => {
    const set = new Set<string>(summary.followUps.map((f) => f.subject));
    return Array.from(set);
  }, [summary.followUps]);

  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      await downloadStudentPedagogicalReportPDF({
        student,
        followUps: pedagogicalFollowUps || [],
        supervisions: sessionSupervisions || [],
        tutors: tutors || [],
        campusName: campus,
        agentName: currentUser?.fullName,
      });
      showToast(`Bilan pédagogique PDF téléchargé pour ${student.fullName}.`, 'success');
    } catch (err) {
      console.error('Erreur export bilan PDF:', err);
      showToast('Erreur lors de la génération du bilan PDF.', 'warning');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const masteryStyle = getMasteryBadgeStyle(summary.latestMastery || undefined);

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-indigo-600 text-white shrink-0">
            <BookOpenCheck className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              Carnet de Suivi Pédagogique — {student.fullName}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Progression académique, évaluations, assiduité aux séances et suivi parental
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isGeneratingPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isGeneratingPdf ? 'Export...' : 'Bilan PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => openFollowUpModal({ student })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Ajouter un Suivi</span>
          </button>
        </div>
      </div>

      {/* Pedagogical Alert Banner */}
      {summary.isPedagogicalAlert && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 p-3 text-xs">
          <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-rose-800 dark:text-rose-300">
              Attention Pédagogique Requise
            </div>
            <div className="text-[11px] text-rose-700 dark:text-rose-300/90 mt-0.5">
              {summary.alertReasons.join(' · ')}
            </div>
          </div>
        </div>
      )}

      {/* 4 Key Pedagogical Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
            Moyenne Évaluations
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-lg font-bold text-slate-900 dark:text-white">
              {summary.averageScore !== null ? `${summary.averageScore.toFixed(1)}/20` : '—'}
            </span>
            {summary.scoreDelta !== null && summary.scoreDelta !== 0 && (
              <span
                className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${
                  summary.scoreDelta > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {summary.scoreDelta > 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {summary.scoreDelta > 0 ? `+${summary.scoreDelta}` : summary.scoreDelta}
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-400">
            {summary.scoredCount} note{summary.scoredCount > 1 ? 's' : ''} enregistrée{summary.scoredCount > 1 ? 's' : ''}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
            Maîtrise Actuelle
          </span>
          <div className="mt-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold ${masteryStyle.bg} ${masteryStyle.text} ${masteryStyle.border}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${masteryStyle.dot}`} />
              <span>{summary.latestMastery || 'Non évalué'}</span>
            </span>
          </div>
          <span className="text-[10px] text-slate-400 block mt-1">
            {summary.latestFollowUp ? `Dernier : ${summary.latestFollowUp.dateFr}` : 'En attente de bilan'}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
            Assiduité Séances
          </span>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">
            {summary.attendanceRate !== null ? `${summary.attendanceRate}%` : '—'}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
            {summary.sessionsDoneCount} Fait · {summary.sessionsToCatchUpPendingCount} À rattraper
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
            Suivis &amp; Parents
          </span>
          <div className="mt-1 font-mono text-lg font-bold text-indigo-600 dark:text-indigo-400">
            {summary.followUpsCount}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
            {summary.parentNotifiedCount} transmis · {summary.pendingParentNotificationCount} à informer
          </span>
        </div>
      </div>

      {/* Score Evolution LineChart */}
      {chartData.length >= 1 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 p-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-indigo-500" />
              <span>Courbe de Performance Scolaire (/20)</span>
            </span>
            <span className="text-[10px] text-slate-400">
              {chartData.length} évaluation{chartData.length > 1 ? 's' : ''}
            </span>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 14, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                <YAxis domain={[0, 20]} ticks={[0, 5, 10, 15, 20]} tick={{ fontSize: 10 }} stroke="#94a3b8" />
                <ReferenceLine
                  y={10}
                  stroke="#10b981"
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                />
                <Tooltip
                  contentStyle={{
                    fontSize: '11px',
                    borderRadius: '10px',
                    border: '1px solid #334155',
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                  }}
                  formatter={(value: any, _name: any, props: any) => [
                    `${value} / 20`,
                    `${props?.payload?.subject || 'Note'}${
                      props?.payload?.mastery ? ` (${props.payload.mastery})` : ''
                    }`,
                  ]}
                />
                <Line
                  type="monotone"
                  dataKey="note"
                  name="Note (/20)"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#6366f1', strokeWidth: 2, stroke: '#ffffff' }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Subject-by-subject Pedagogical Status */}
      {summary.subjectStats.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Suivi par Matière Inscrite
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {summary.subjectStats.map((st) => {
              const stBadge = getMasteryBadgeStyle(st.latestMastery);
              return (
                <div
                  key={st.subject}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-slate-900 dark:text-white truncate">
                      {st.subject}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                      {st.tutorName ? `Enc. : ${st.tutorName}` : 'Encadreur non attribué'} ·{' '}
                      {st.entriesCount} bilan{st.entriesCount > 1 ? 's' : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    {st.averageScore !== null && (
                      <div className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        {st.averageScore.toFixed(1)}/20
                      </div>
                    )}
                    {st.latestMastery ? (
                      <span
                        className={`inline-block text-[9.5px] font-bold px-1.5 py-0.2 rounded border ${stBadge.bg} ${stBadge.text} ${stBadge.border}`}
                      >
                        {st.latestMastery}
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400 italic">À évaluer</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Pedagogical Timeline */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Historique des Bilans &amp; Évaluations ({filteredFollowUps.length})
          </span>

          {distinctSubjects.length > 1 && (
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="all">Toutes les matières</option>
              {distinctSubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          )}
        </div>

        {filteredFollowUps.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
            <BookOpenCheck className="h-7 w-7 text-indigo-400 mx-auto opacity-75" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Aucun suivi pédagogique enregistré pour cet élève
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Enregistrez une première évaluation, observation de séance ou bilan périodique pour démarrer le carnet de suivi de {student.fullName}.
            </p>
            <button
              type="button"
              onClick={() => openFollowUpModal({ student })}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Créer le 1er suivi</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredFollowUps.map((fu) => {
              const mStyle = getMasteryBadgeStyle(fu.masteryLevel);
              return (
                <div
                  key={fu.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-xs text-slate-900 dark:text-white">
                          {fu.subject}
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
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {fu.dateFr} · {fu.periodLabel}
                        </span>
                        {fu.tutorName && <span>· Encadreur : {fu.tutorName}</span>}
                        {fu.participationLevel && <span>· Participation : {fu.participationLevel}</span>}
                        {fu.homeworkCompletion && <span>· Devoirs : {fu.homeworkCompletion}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePedagogicalParentNotified(fu.id)}
                        title={
                          fu.parentNotified
                            ? 'Marquer comme non transmis aux parents'
                            : 'Marquer le parent comme informé'
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold border transition-colors cursor-pointer ${
                          fu.parentNotified
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                            : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                        }`}
                      >
                        <PhoneCall className="h-3 w-3" />
                        <span>{fu.parentNotified ? 'Parent informé' : 'Informer parent'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openFollowUpModal({ student, followUp: fu })}
                        title="Modifier ce suivi"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Edit className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setFollowUpToDelete(fu)}
                        title="Supprimer ce suivi"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                    {fu.observations}
                  </p>

                  {(fu.strengths || fu.areasToImprove || fu.actionPlan) && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1.5 border-t border-slate-200/80 dark:border-slate-700/60 text-[11px]">
                      {fu.strengths && (
                        <div className="text-emerald-700 dark:text-emerald-300">
                          <span className="font-bold inline-flex items-center gap-1">
                            <Sparkles className="h-3 w-3" /> Points forts :
                          </span>{' '}
                          {fu.strengths}
                        </div>
                      )}
                      {fu.areasToImprove && (
                        <div className="text-amber-700 dark:text-amber-300">
                          <span className="font-bold inline-flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" /> À consolider :
                          </span>{' '}
                          {fu.areasToImprove}
                        </div>
                      )}
                      {fu.actionPlan && (
                        <div className="text-indigo-700 dark:text-indigo-300">
                          <span className="font-bold inline-flex items-center gap-1">
                            <Target className="h-3 w-3" /> Plan d'action :
                          </span>{' '}
                          {fu.actionPlan}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="text-[10px] text-slate-400">
                    Saisi par {fu.agentName} ({fu.agentRole})
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Attendance / Session Supervision Correlation */}
      {summary.relevantSupervisions.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <ClipboardCheck className="h-3.5 w-3.5 text-indigo-500" />
            <span>Dernières Séances Contrôlées ({summary.relevantSupervisions.length})</span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 overflow-hidden">
            {summary.relevantSupervisions.slice(0, 6).map((sup) => (
              <div
                key={sup.id}
                className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                    {sup.subject} · {sup.dayOfWeek} {sup.dateFr} ({sup.startTime}–{sup.endTime},{' '}
                    {formatSessionHours(sup.durationHours)})
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                    Encadreur : {sup.tutorName}
                    {sup.reason ? ` · Motif : ${sup.reason}` : ''}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                    sup.supervisionStatus === 'Fait'
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : sup.catchUpStatus === 'Rattrapé'
                      ? 'bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300'
                      : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {sup.supervisionStatus === 'Fait' ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      Fait
                    </>
                  ) : sup.catchUpStatus === 'Rattrapé' ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      Rattrapé
                    </>
                  ) : (
                    <>
                      <Clock className="h-3 w-3" />
                      À rattraper
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      <ConfirmDeleteModal
        isOpen={!!followUpToDelete}
        title="Supprimer cette fiche de suivi ?"
        message={
          followUpToDelete
            ? `Voulez-vous supprimer le suivi "${followUpToDelete.subject}" du ${followUpToDelete.dateFr} pour ${student.fullName} ?`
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
