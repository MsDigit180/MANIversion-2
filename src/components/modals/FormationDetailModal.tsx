import React, { useMemo, useState } from 'react';
import {
  X,
  Presentation,
  Users,
  Calendar,
  MapPin,
  Award,
  Download,
  FileSpreadsheet,
  Plus,
  Coins,
  CheckCircle2,
  Trash2,
  Edit,
  AlertCircle,
  BookOpen,
  History,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Formation, FormationEnrollment, FormationEnrollmentStatus } from '../../types';
import {
  FORMATION_ENROLLMENT_STATUSES,
  computeFormationStats,
  exportFormationParticipantsCSV,
  getFormationFormatStyle,
  getFormationStatusStyle,
} from '../../utils/formationUtils';
import { formatISODateToFrench } from '../../utils/dateUtils';
import {
  downloadFormationCertificatePDF,
  downloadFormationFichePDF,
} from '../../utils/pdfExportUtils';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { RecordHistoryModal, HistoryModalTarget } from './RecordHistoryModal';

interface FormationDetailModalProps {
  formation: Formation | null;
  onClose: () => void;
}

const PAYMENT_METHODS = [
  'Espèces',
  'Airtel Money',
  'Moov Flooz',
  'Wave / Mobile Money',
  'Amana Transfert',
  "Nita Transfert d'argent",
  'Virement Bancaire',
];

export const FormationDetailModal: React.FC<FormationDetailModalProps> = ({
  formation,
  onClose,
}) => {
  const {
    formations,
    formationEnrollments,
    students,
    enrollInFormation,
    recordFormationPayment,
    updateFormationEnrollmentStatus,
    deleteFormationEnrollment,
    openFormationModal,
    campus,
    currentUser,
    showToast,
  } = useApp();

  const [subTab, setSubTab] = useState<'participants' | 'specs'>('participants');

  // Enrollment form state
  const [showEnrollForm, setShowEnrollForm] = useState(false);
  const [participantSource, setParticipantSource] = useState<'external' | 'student'>('external');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [participantName, setParticipantName] = useState('');
  const [participantPhone, setParticipantPhone] = useState('');
  const [participantEmail, setParticipantEmail] = useState('');
  const [participantProfile, setParticipantProfile] = useState('');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [initialPaidAmount, setInitialPaidAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<string>('Espèces');
  const [enrollNotes, setEnrollNotes] = useState('');
  const [enrollError, setEnrollError] = useState('');
  const [isEnrolling, setIsEnrolling] = useState(false);

  // Payment settlement inline state
  const [payingEnrollment, setPayingEnrollment] = useState<FormationEnrollment | null>(null);
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [settleMethod, setSettleMethod] = useState<string>('Espèces');
  const [isSettling, setIsSettling] = useState(false);

  // Delete confirmation
  const [enrollmentToDelete, setEnrollmentToDelete] = useState<FormationEnrollment | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<HistoryModalTarget | null>(null);

  // Always resolve latest live formation object from context
  const liveFormation = useMemo(() => {
    if (!formation) return null;
    return formations.find((f) => f.id === formation.id) || formation;
  }, [formation, formations]);

  const stats = useMemo(() => {
    if (!liveFormation) return null;
    return computeFormationStats(liveFormation, formationEnrollments);
  }, [liveFormation, formationEnrollments]);

  if (!liveFormation || !stats) return null;

  const statusStyle = getFormationStatusStyle(liveFormation.status);
  const formatStyle = getFormationFormatStyle(liveFormation.format);
  const baseUnitPrice = stats.totalUnitPrice;
  const computedNetFee = Math.max(0, baseUnitPrice - Math.max(0, discountAmount));

  const openEnrollDrawer = () => {
    setParticipantSource('external');
    setSelectedStudentId('');
    setParticipantName('');
    setParticipantPhone('');
    setParticipantEmail('');
    setParticipantProfile(liveFormation.targetAudience || '');
    setDiscountAmount(0);
    setInitialPaidAmount(baseUnitPrice);
    setPaymentMethod('Espèces');
    setEnrollNotes('');
    setEnrollError('');
    setShowEnrollForm(true);
    setSubTab('participants');
  };

  const handleSelectExistingStudent = (stuId: string) => {
    setSelectedStudentId(stuId);
    const stu = students.find((s) => s.id === stuId);
    if (stu) {
      setParticipantName(stu.fullName);
      setParticipantPhone(stu.guardianPhone || '');
      setParticipantProfile(`${stu.level} (${stu.stream})`);
    }
  };

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollError('');
    if (!participantName.trim()) {
      setEnrollError('Veuillez saisir le nom du participant.');
      return;
    }

    setIsEnrolling(true);
    try {
      await enrollInFormation({
        formationId: liveFormation.id,
        studentId: participantSource === 'student' && selectedStudentId ? selectedStudentId : undefined,
        participantName: participantName.trim(),
        participantPhone: participantPhone.trim() || 'Non précisé',
        participantEmail: participantEmail.trim() || undefined,
        participantProfile: participantProfile.trim() || undefined,
        discountAmount: Math.max(0, Number(discountAmount || 0)),
        initialPaidAmount: Math.max(0, Number(initialPaidAmount || 0)),
        paymentMethod,
        notes: enrollNotes.trim() || undefined,
      });
      setShowEnrollForm(false);
    } catch (err: any) {
      setEnrollError(err?.message || "Impossible d'inscrire ce participant.");
    } finally {
      setIsEnrolling(false);
    }
  };

  const handleConfirmSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingEnrollment) return;
    setIsSettling(true);
    try {
      await recordFormationPayment({
        enrollmentId: payingEnrollment.id,
        amount: settleAmount,
        paymentMethod: settleMethod,
      });
      setPayingEnrollment(null);
    } finally {
      setIsSettling(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto">
        {/* Top Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                {liveFormation.code}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                {liveFormation.status}
              </span>
              <span
                className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-semibold ${formatStyle}`}
              >
                {liveFormation.format}
              </span>
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white mt-1 truncate">
              {liveFormation.title}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {liveFormation.category} · Formateur : {liveFormation.instructorName} ·{' '}
              {formatISODateToFrench(liveFormation.startDate)} →{' '}
              {formatISODateToFrench(liveFormation.endDate)} ({liveFormation.durationHours}h)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await downloadFormationFichePDF({
                  formation: liveFormation,
                  enrollments: stats.enrollments,
                  campusName: campus,
                  agentName: currentUser?.fullName,
                });
                showToast('Fiche officielle PDF de la formation téléchargée.', 'success');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Fiche PDF</span>
            </button>

            <button
              type="button"
              onClick={() => openFormationModal(liveFormation)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Edit className="h-3.5 w-3.5" />
              <span>Modifier</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 px-5 py-3 bg-slate-50/40 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 p-2.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
              Tarif Unique
            </span>
            <span className="font-mono text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
              {stats.totalUnitPrice.toLocaleString('fr-FR')} F
            </span>
            {liveFormation.registrationFee ? (
              <span className="block text-[10px] text-slate-400">
                dont {liveFormation.registrationFee.toLocaleString('fr-FR')} F support
              </span>
            ) : null}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 p-2.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
              Places Occupées
            </span>
            <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
              {stats.enrolledCount} / {liveFormation.maxCapacity}
            </span>
            <span className="block text-[10px] text-slate-400">
              {stats.remainingSeats} place{stats.remainingSeats > 1 ? 's' : ''} restante{stats.remainingSeats > 1 ? 's' : ''} ({stats.fillRate}%)
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 p-2.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
              Recettes Encaissées
            </span>
            <span className="font-mono text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
              {stats.collectedRevenue.toLocaleString('fr-FR')} F
            </span>
            <span className="block text-[10px] text-slate-400">
              sur {stats.expectedRevenue.toLocaleString('fr-FR')} F attendus
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 p-2.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
              Reste à Percevoir
            </span>
            <span className="font-mono text-sm font-extrabold text-amber-600 dark:text-amber-400">
              {stats.remainingRevenue.toLocaleString('fr-FR')} F
            </span>
            <span className="block text-[10px] text-slate-400">
              {stats.certifiedCount} certifié{stats.certifiedCount > 1 ? 's' : ''}
            </span>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => setSubTab('participants')}
              className={`pb-2.5 font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                subTab === 'participants'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Participants &amp; Encaissements ({stats.enrollments.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('specs')}
              className={`pb-2.5 font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                subTab === 'specs'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Caractéristiques &amp; Programme</span>
            </button>
          </div>

          {subTab === 'participants' && (
            <div className="flex items-center gap-2 pb-2">
              {stats.enrollments.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    exportFormationParticipantsCSV(liveFormation, stats.enrollments);
                    showToast('Liste CSV des participants téléchargée.', 'success');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="h-3 w-3" />
                  <span>CSV</span>
                </button>
              )}

              <button
                type="button"
                onClick={openEnrollDrawer}
                disabled={stats.remainingSeats === 0}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {stats.remainingSeats === 0 ? 'Complet' : 'Inscrire un Participant'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-5 max-h-[60vh] overflow-y-auto space-y-4 text-xs">
          {subTab === 'participants' ? (
            <>
              {/* Enroll Form */}
              {showEnrollForm && (
                <form
                  onSubmit={handleEnrollSubmit}
                  className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-900 dark:text-indigo-200">
                      Nouvelle Inscription à « {liveFormation.title} »
                    </span>
                    <div className="inline-flex rounded-lg bg-white dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setParticipantSource('external')}
                        className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                          participantSource === 'external'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Participant externe
                      </button>
                      <button
                        type="button"
                        onClick={() => setParticipantSource('student')}
                        className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                          participantSource === 'student'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Élève du centre
                      </button>
                    </div>
                  </div>

                  {enrollError && (
                    <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 dark:bg-rose-950/40 px-3 py-1.5 text-rose-700 dark:text-rose-300">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{enrollError}</span>
                    </div>
                  )}

                  {participantSource === 'student' && (
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Choisir un élève inscrit
                      </label>
                      <select
                        value={selectedStudentId}
                        onChange={(e) => handleSelectExistingStudent(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                      >
                        <option value="">— Sélectionner un élève —</option>
                        {students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({s.matricule} · {s.level})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Nom complet <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={participantName}
                        onChange={(e) => setParticipantName(e.target.value)}
                        placeholder="Nom & Prénom"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                        required
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Téléphone <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={participantPhone}
                        onChange={(e) => setParticipantPhone(e.target.value)}
                        placeholder="+227 90..."
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                        required
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Profil / Niveau
                      </label>
                      <input
                        type="text"
                        value={participantProfile}
                        onChange={(e) => setParticipantProfile(e.target.value)}
                        placeholder="Étudiant, Agent, Lycéen..."
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Remise (FCFA)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={baseUnitPrice}
                        step={500}
                        value={discountAmount}
                        onChange={(e) => {
                          const d = Math.max(0, Math.min(baseUnitPrice, Number(e.target.value)));
                          setDiscountAmount(d);
                          setInitialPaidAmount(Math.max(0, baseUnitPrice - d));
                        }}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Montant Versé (sur {computedNetFee.toLocaleString()} F)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={computedNetFee}
                        step={500}
                        value={initialPaidAmount}
                        onChange={(e) =>
                          setInitialPaidAmount(
                            Math.max(0, Math.min(computedNetFee, Number(e.target.value)))
                          )
                        }
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono font-bold text-emerald-700 dark:text-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Mode de Paiement
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-slate-900 dark:text-white"
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Email (optionnel)
                      </label>
                      <input
                        type="email"
                        value={participantEmail}
                        onChange={(e) => setParticipantEmail(e.target.value)}
                        placeholder="email@exemple.com"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowEnrollForm(false)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={isEnrolling}
                      className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-1.5 font-semibold text-white cursor-pointer"
                    >
                      {isEnrolling ? 'Inscription...' : "Valider l'Inscription"}
                    </button>
                  </div>
                </form>
              )}

              {/* Inline Balance Payment Box */}
              {payingEnrollment && (
                <form
                  onSubmit={handleConfirmSettlement}
                  className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 flex flex-wrap items-end gap-3"
                >
                  <div className="flex-1 min-w-[180px]">
                    <div className="font-bold text-emerald-800 dark:text-emerald-300">
                      Encaisser un versement — {payingEnrollment.participantName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Reste dû :{' '}
                      <strong className="font-mono">
                        {(payingEnrollment.agreedFee - payingEnrollment.paidAmount).toLocaleString()} F
                      </strong>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
                      Montant (FCFA)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={payingEnrollment.agreedFee - payingEnrollment.paidAmount}
                      value={settleAmount}
                      onChange={(e) => setSettleAmount(Number(e.target.value))}
                      className="w-32 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-mono font-bold text-slate-900 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
                      Canal
                    </label>
                    <select
                      value={settleMethod}
                      onChange={(e) => setSettleMethod(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-slate-900 dark:text-white"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPayingEnrollment(null)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={isSettling}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 font-semibold text-white cursor-pointer"
                    >
                      {isSettling ? '...' : 'Encaisser'}
                    </button>
                  </div>
                </form>
              )}

              {/* Participants Table */}
              {stats.enrollments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
                  <Users className="h-7 w-7 text-indigo-400 mx-auto opacity-75" />
                  <p className="font-semibold text-slate-700 dark:text-slate-200">
                    Aucun participant inscrit à cette formation
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Inscrivez des élèves du centre ou des participants externes en cliquant sur « Inscrire un Participant ».
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="py-2.5 px-3">Participant</th>
                        <th className="py-2.5 px-3">Tarif &amp; Payé</th>
                        <th className="py-2.5 px-3">Paiement</th>
                        <th className="py-2.5 px-3">Statut Formation</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {stats.enrollments.map((enr) => {
                        const rem = Math.max(0, enr.agreedFee - enr.paidAmount);
                        return (
                          <tr key={enr.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900 dark:text-white">
                                {enr.participantName}
                              </div>
                              <div className="text-[10.5px] text-slate-500">
                                <span className="font-mono">{enr.enrollmentNumber}</span> · {enr.participantPhone}
                                {enr.participantProfile ? ` · ${enr.participantProfile}` : ''}
                              </div>
                            </td>

                            <td className="py-2.5 px-3 font-mono">
                              <div className="font-bold text-slate-800 dark:text-slate-100">
                                {enr.paidAmount.toLocaleString('fr-FR')} / {enr.agreedFee.toLocaleString('fr-FR')} F
                              </div>
                              {rem > 0 && (
                                <div className="text-[10px] text-amber-600 dark:text-amber-400">
                                  Reste : {rem.toLocaleString('fr-FR')} F
                                </div>
                              )}
                            </td>

                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
                                  enr.paymentStatus === 'Payé'
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : enr.paymentStatus === 'Partiel'
                                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {enr.paymentStatus}
                              </span>
                            </td>

                            <td className="py-2.5 px-3">
                              <select
                                value={enr.status}
                                onChange={(e) =>
                                  updateFormationEnrollmentStatus(
                                    enr.id,
                                    e.target.value as FormationEnrollmentStatus
                                  )
                                }
                                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                              >
                                {FORMATION_ENROLLMENT_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                {rem > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPayingEnrollment(enr);
                                      setSettleAmount(rem);
                                      setSettleMethod('Espèces');
                                    }}
                                    title="Encaisser le solde restant"
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2 py-1 text-[10.5px] font-semibold text-white cursor-pointer"
                                  >
                                    <Coins className="h-3 w-3" />
                                    <span>Encaisser</span>
                                  </button>
                                )}

                                {liveFormation.certificateDelivered && enr.status === 'Certifié' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await downloadFormationCertificatePDF({
                                        formation: liveFormation,
                                        enrollment: enr,
                                        campusName: campus,
                                      });
                                      showToast(
                                        `Attestation PDF générée pour ${enr.participantName}.`,
                                        'success'
                                      );
                                    }}
                                    title="Télécharger l'Attestation de Formation PDF"
                                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-1 text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
                                  >
                                    <Award className="h-3 w-3" />
                                    <span>Attestation</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setHistoryTarget({ type: 'formationEnrollment', record: enr })
                                  }
                                  title="Voir l'historique des modifications de cette inscription"
                                  aria-label={`Historique de ${enr.participantName}`}
                                  className="p-1 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <History className="h-3.5 w-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setEnrollmentToDelete(enr)}
                                  title="Retirer cette inscription"
                                  className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Logistique &amp; Encadrement
                  </div>
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                    <Calendar className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                    <span>
                      Du {formatISODateToFrench(liveFormation.startDate)} au{' '}
                      {formatISODateToFrench(liveFormation.endDate)} · {liveFormation.durationHours}h
                    </span>
                  </div>
                  {liveFormation.scheduleText && (
                    <div className="text-slate-600 dark:text-slate-300">
                      Horaires : {liveFormation.scheduleText}
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                    <MapPin className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    <span>{liveFormation.location || 'Centre Cabinet MANI'}</span>
                  </div>
                  <div className="text-slate-700 dark:text-slate-200">
                    Formateur : <strong>{liveFormation.instructorName}</strong>
                    {liveFormation.instructorTitle ? ` (${liveFormation.instructorTitle})` : ''}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Public, Prérequis &amp; Certification
                  </div>
                  <div>
                    Public cible : <strong>{liveFormation.targetAudience}</strong>
                  </div>
                  <div>
                    Niveau : <strong>{liveFormation.level}</strong>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2
                      className={`h-3.5 w-3.5 ${
                        liveFormation.certificateDelivered ? 'text-emerald-500' : 'text-slate-400'
                      }`}
                    />
                    <span>
                      {liveFormation.certificateDelivered
                        ? 'Attestation officielle délivrée en fin de formation'
                        : 'Formation sans attestation'}
                    </span>
                  </div>
                  {liveFormation.prerequisites && (
                    <div>Prérequis : {liveFormation.prerequisites}</div>
                  )}
                  {liveFormation.materialsIncluded && (
                    <div>Supports inclus : {liveFormation.materialsIncluded}</div>
                  )}
                </div>
              </div>

              {liveFormation.description && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Présentation
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 whitespace-pre-line">
                    {liveFormation.description}
                  </p>
                </div>
              )}

              {liveFormation.objectives && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Objectifs Pédagogiques
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 whitespace-pre-line">
                    {liveFormation.objectives}
                  </p>
                </div>
              )}

              {liveFormation.syllabus && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Programme &amp; Modules
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 whitespace-pre-line">
                    {liveFormation.syllabus}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDeleteModal
        isOpen={!!enrollmentToDelete}
        title="Retirer ce participant ?"
        message={
          enrollmentToDelete
            ? `Voulez-vous supprimer l'inscription ${enrollmentToDelete.enrollmentNumber} de ${enrollmentToDelete.participantName} ?`
            : ''
        }
        isDeleting={isDeleting}
        onClose={() => setEnrollmentToDelete(null)}
        onConfirm={async () => {
          if (!enrollmentToDelete) return;
          setIsDeleting(true);
          try {
            await deleteFormationEnrollment(enrollmentToDelete.id);
            setEnrollmentToDelete(null);
          } finally {
            setIsDeleting(false);
          }
        }}
      />

      <RecordHistoryModal
        target={historyTarget}
        onClose={() => setHistoryTarget(null)}
      />
    </div>
  );
};
