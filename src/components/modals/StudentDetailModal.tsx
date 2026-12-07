import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  GraduationCap,
  CreditCard,
  ShoppingBag,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Phone,
  Calendar,
  DollarSign,
  UserCheck,
  UserX,
  BadgeCheck,
  Edit,
  BookOpen,
  Lock,
  Plus,
  Layers,
  Users,
  Sparkles,
  UserPlus,
  Trash2,
  BookOpenCheck,
  History,
} from 'lucide-react';
import { StudentPedagogicalSection } from '../pedagogie/StudentPedagogicalSection';
import { Student, PaymentReceipt } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatSessionHours, calculateWeeklyHours } from '../../utils/dateUtils';
import { getStudentsInSameGroup, getStudentGroup } from '../../utils/groupUtils';
import { getStudentSiblings } from '../../utils/familyUtils';
import {
  isPrimaryStudent,
  getPrimaryTutorForStudent,
  getStudentPedagogicalCoverage,
} from '../../utils/tutorAssignmentValidation';
import { SelectGroupForStudentModal } from './SelectGroupForStudentModal';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { RecordHistoryModal, HistoryModalTarget } from './RecordHistoryModal';
import {
  getInscriptionAccount,
  getEncadrementAccount,
  getInscriptionBalance,
  isInscriptionCategory,
  isEncadrementCategory,
  getFinancialStatusBadge,
  getStudentPaymentSchedule,
  getPaymentCoveredMonthKey,
  formatPaymentCoveredMonthLabel,
  getCurrentYearMonth,
  getStudentMonthlyPaymentMap,
} from '../../utils/financialUtils';
import { formatYYYYMMToFrench } from '../../utils/dateUtils';

interface StudentDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: Student | null;
  initialSubTab?: 'tutors' | 'pedagogy' | 'payments' | 'supplies' | 'exams';
}

export const StudentDetailModal: React.FC<StudentDetailModalProps> = ({
  isOpen,
  onClose,
  student,
  initialSubTab = 'tutors',
}) => {
  const {
    getStudentPayments,
    getStudentExams,
    getStudentSupplies,
    setSelectedReceipt,
    setIsStopTutoringModalOpen,
    setSelectedStudentForStop,
    setIsNewPaymentModalOpen,
    setEditingStudent,
    setIsNewStudentModalOpen,
    tutors,
    students,
    setIsAssignModalOpen,
    setSelectedStudentForAssignment,
    setSelectedGroupForDetail,
    setIsGroupDetailModalOpen,
    setFamilyPaymentTargetParent,
    deletePayment,
    getStudentPedagogicalFollowUps,
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'tutors' | 'pedagogy' | 'payments' | 'supplies' | 'exams'>(initialSubTab);
  const [isSelectGroupModalOpen, setIsSelectGroupModalOpen] = useState(false);
  const [paymentToDelete, setPaymentToDelete] = useState<PaymentReceipt | null>(null);
  const [isDeletingPayment, setIsDeletingPayment] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<HistoryModalTarget | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveSubTab(initialSubTab);
    }
  }, [isOpen, initialSubTab, student?.id]);

  if (!isOpen || !student) return null;

  const studentFollowUps = getStudentPedagogicalFollowUps(student.id);

  const studentGroup = getStudentGroup(student, students, tutors);
  const groupMates = getStudentsInSameGroup(student, students);
  const siblings = getStudentSiblings(student, students);

  const studentPayments = getStudentPayments(student.id);
  const studentExams = getStudentExams(student.id);
  const studentSupplies = getStudentSupplies(student.id);

  const inscriptionAccount = getInscriptionAccount(student);
  const encadrementAccount = getEncadrementAccount(student);
  const isStopped = student.tutoringStatus !== 'Actif';
  const currentMonthYYYYMM = getCurrentYearMonth();
  const currentMonthLabel = formatYYYYMMToFrench(currentMonthYYYYMM);
  const monthlyEncadrementPaid =
    getStudentMonthlyPaymentMap([student], studentPayments, currentMonthYYYYMM).get(student.id) || 0;
  const encadrementSchedule = getStudentPaymentSchedule(student, new Date(), monthlyEncadrementPaid, {
    payments: studentPayments,
  });
  const inscriptionRemaining = getInscriptionBalance(student);
  const encadrementRemaining = isStopped
    ? 0
    : Math.max(0, (encadrementAccount?.due ?? student.monthlyFee) - monthlyEncadrementPaid);
  const inscriptionBadge = getFinancialStatusBadge(inscriptionAccount?.status);
  const encadrementBadge = getFinancialStatusBadge(
    encadrementAccount?.status,
    student,
    'encadrement',
    monthlyEncadrementPaid,
    studentPayments
  );

  // Séparation stricte des paiements par compte
  const inscriptionPayments = studentPayments.filter((p) => isInscriptionCategory(p.category));
  const encadrementPayments = studentPayments.filter((p) => isEncadrementCategory(p.category));
  const totalInscriptionPaid = inscriptionPayments.reduce((s, p) => s + (p.amount || 0), 0);
  const totalEncadrementPaid = encadrementPayments.reduce((s, p) => s + (p.amount || 0), 0);

  const isPrimary = isPrimaryStudent(student);

  // Couverture matière par matière
  const subjectCoverage = getStudentPedagogicalCoverage(student, tutors);
  const primaryTutor = isPrimary ? getPrimaryTutorForStudent(student, tutors) : null;

  // Calcul du quota hebdomadaire
  const weeklySessions = student.sessionsPerWeek || 3;
  const weeklyHours = calculateWeeklyHours(weeklySessions);

  const handleOpenAssignModal = () => {
    setSelectedStudentForAssignment(student);
    setIsAssignModalOpen(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850">
          <div className="flex items-center gap-3">
            <div className="relative h-12 w-12 rounded-full overflow-hidden bg-indigo-100 dark:bg-indigo-950/60 ring-2 ring-indigo-500/30 flex items-center justify-center shrink-0">
              <img
                src={student.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'}
                alt={student.fullName}
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {student.fullName}
                </h2>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800">
                  {student.matricule}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    student.gender === 'Féminin (F)'
                      ? 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20'
                      : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                  }`}
                >
                  {student.gender === 'Féminin (F)' ? 'F' : 'M'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {student.level} · Cycle {student.stream}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-bold text-[11px] border border-purple-200 dark:border-purple-800">
                  <GraduationCap className="h-3 w-3" />
                  {student.promotion || 'Promotion 2026-2027'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHistoryTarget({ type: 'student', record: student })}
              title="Voir l'historique des modifications du dossier"
              aria-label={`Historique des modifications de ${student.fullName}`}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-300 dark:hover:border-indigo-600 transition-colors cursor-pointer"
            >
              <History className="h-4 w-4" />
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 rounded-lg cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Status Highlights Grid - 6 cartes incluant les 2 comptes isolés */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {/* Promotion / Cohorte */}
            <div className="rounded-xl border border-purple-200 dark:border-purple-900/50 bg-purple-50/50 dark:bg-purple-950/20 p-3.5">
              <span className="text-[11px] text-purple-600 dark:text-purple-400 uppercase tracking-wider font-semibold block mb-1">
                Promotion / Cohorte
              </span>
              <div className="flex items-center gap-1.5">
                <GraduationCap className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0" />
                <span className="text-xs font-bold text-purple-700 dark:text-purple-300 truncate">
                  {student.promotion || 'Promotion 2026-2027'}
                </span>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-mono">
                Cohorte d'encadrement
              </div>
            </div>

            {/* Tutoring Status */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold block mb-1">
                Statut Encadrement
              </span>
              <div className="flex items-center gap-1.5">
                {isStopped ? (
                  <>
                    <UserX className="h-4 w-4 text-rose-500 shrink-0" />
                    <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                      {student.tutoringStatus}
                    </span>
                  </>
                ) : (
                  <>
                    <UserCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      Actif en cours
                    </span>
                  </>
                )}
              </div>
              {student.stopDate && (
                <div className="text-[10px] text-rose-500 mt-1 font-mono">
                  Arrêté le {student.stopDate}
                </div>
              )}
            </div>

            {/* Weekly Sessions Quota */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold block mb-1">
                Quota Hebdomadaire
              </span>
              <div className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-indigo-500 shrink-0" />
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {weeklySessions} séance{weeklySessions > 1 ? 's' : ''}/semaine
                </span>
              </div>
              <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono mt-1 font-semibold">
                = {formatSessionHours(weeklyHours)} / sem. (1h30/séance)
              </div>
            </div>

            {/* COMPTE ISOLÉ 1 : FRAIS D'INSCRIPTION */}
            <div className="rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 p-3.5 relative overflow-hidden">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] text-amber-800 dark:text-amber-300 uppercase tracking-wider font-bold">
                  Compte Inscription
                </span>
                <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${inscriptionBadge.badgeClass}`}>
                  {inscriptionBadge.label}
                </span>
              </div>
              <div className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                {(inscriptionAccount?.paid ?? 0).toLocaleString()} / {(inscriptionAccount?.due ?? 10000).toLocaleString()} FCFA
              </div>
              <div className="text-[10px] mt-1">
                {inscriptionRemaining > 0 ? (
                  <span className="text-rose-600 dark:text-rose-400 font-semibold font-mono">
                    Reste dû : {inscriptionRemaining.toLocaleString()} FCFA
                  </span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    ✓ Totalement réglé
                  </span>
                )}
              </div>
              <div className="text-[9px] text-amber-600/80 dark:text-amber-400/70 mt-0.5 italic">
                Frais d'admission uniques
              </div>
            </div>

            {/* COMPTE ISOLÉ 2 : FRAIS D'ENCADREMENT (RECOUVREMENT MENSUEL) */}
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 relative overflow-hidden">
              <div className="flex items-center justify-between mb-1 gap-1">
                <span className="text-[11px] text-emerald-800 dark:text-emerald-300 uppercase tracking-wider font-bold truncate">
                  Encadrement · {currentMonthLabel}
                </span>
                <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border shrink-0 ${encadrementBadge.badgeClass}`}>
                  {encadrementBadge.label}
                </span>
              </div>
              {isStopped ? (
                <>
                  <div className="font-semibold text-xs text-slate-600 dark:text-slate-300 mt-1">
                    Non concerné par le recouvrement
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                    Élève en arrêt ({student.tutoringStatus})
                  </div>
                </>
              ) : (
                <>
                  <div className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                    {monthlyEncadrementPaid.toLocaleString()} / {(encadrementAccount?.due ?? student.monthlyFee).toLocaleString()} FCFA
                  </div>
                  <div className="text-[10px] mt-1">
                    {encadrementRemaining > 0 ? (
                      <span
                        className={`font-semibold font-mono ${
                          encadrementSchedule.isOverdue
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        Reste dû ({currentMonthLabel}) : {encadrementRemaining.toLocaleString()} FCFA
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        ✓ Mois réglé à jour
                      </span>
                    )}
                  </div>
                  <div className="text-[9px] text-emerald-700/90 dark:text-emerald-400/80 mt-0.5">
                    Début prest. : <strong className="font-mono">{encadrementSchedule.serviceStartDate}</strong>
                    {encadrementSchedule.cycleStartDate &&
                    encadrementSchedule.cycleStartDate !== encadrementSchedule.serviceStartDate &&
                    encadrementSchedule.paymentStatus !== 'A jour'
                      ? <> · Cycle : <strong className="font-mono">{encadrementSchedule.cycleStartDate}</strong></>
                      : null}{' '}
                    · Limite : <strong className="font-mono">{encadrementSchedule.overdueDate}</strong>
                  </div>
                </>
              )}
            </div>

            {/* Traceability Agent */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold block mb-1">
                Agent Enregistreur
              </span>
              <div className="flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <BadgeCheck className="h-3.5 w-3.5 text-indigo-500" />
                <span className="truncate">{student.agentName}</span>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                {student.agentRole}
              </div>
            </div>
          </div>

          {/* USER REQUIREMENT: ENCADREMENT & MATIÈRES ATTRIBUÉES AVEC NOM ET PHOTO */}
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-indigo-100 dark:border-indigo-900/50">
              <div className="flex items-center gap-2">
                <div className="p-1 rounded-lg bg-indigo-600 text-white">
                  <GraduationCap className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200">
                    Encadrement Pédagogique & Matières Attribuées
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isPrimary
                      ? 'Niveau Primaire : 1 seul et unique encadreur référent'
                      : 'Niveau Collège & Lycée : Matières distinctes par encadreur'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenAssignModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Gérer les Affectations</span>
              </button>
            </div>

            {/* CAS 1 : PRIMAIRE -> ENCADREUR UNIQUE RÉFÉRENT */}
            {isPrimary ? (
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {primaryTutor ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={primaryTutor.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'}
                        alt={primaryTutor.fullName}
                        className="h-11 w-11 rounded-full object-cover ring-2 ring-indigo-500/30"
                      />
                      <div>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wider block">
                          Encadreur Référent Unique
                        </span>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                          {primaryTutor.fullName}
                        </h4>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {primaryTutor.matricule} · <a href={`tel:${primaryTutor.phone}`} className="text-indigo-600 dark:text-indigo-400 hover:underline">{primaryTutor.phone}</a>
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        Toutes matières couvertes
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-3 text-xs text-slate-400">
                    <span className="block font-medium text-amber-600 dark:text-amber-400 mb-1">
                      Aucun encadreur référent attribué pour le moment.
                    </span>
                    Cliquez sur "Gérer les Affectations" pour attribuer un encadreur unique.
                  </div>
                )}
              </div>
            ) : (
              /* CAS 2 : COLLÈGE & LYCÉE -> TABLEAU PAR MATIÈRE AVEC NOM ET PHOTO */
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {subjectCoverage.map((item) => (
                  <div
                    key={item.subject}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 transition-colors ${
                      item.isAssigned
                        ? 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                        : 'bg-amber-50/50 dark:bg-amber-950/20 border-dashed border-amber-300 dark:border-amber-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.isAssigned && item.tutorAvatar ? (
                        <img
                          src={item.tutorAvatar}
                          alt={item.tutorName}
                          className="h-9 w-9 rounded-full object-cover ring-1 ring-indigo-500 shrink-0"
                        />
                      ) : (
                        <div className="h-9 w-9 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center shrink-0 text-slate-400">
                          <BookOpen className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="font-bold text-xs text-slate-900 dark:text-white block truncate">
                          {item.subject}
                        </span>
                        {item.isAssigned ? (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                            {item.tutorName}{' '}
                            <span className="text-[10px] text-slate-400 font-mono">
                              ({item.tutorMatricule})
                            </span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-amber-600 dark:text-amber-400 italic">
                            Non attribué
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        item.isAssigned
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {item.isAssigned ? 'Attribué' : 'À planifier'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Guardian & Details */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Tuteur Légal :</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{student.guardianName}</span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Téléphone Tuteur :</span>
                <a href={`tel:${student.guardianPhone}`} className="font-mono text-indigo-600 dark:text-indigo-400 font-semibold hover:underline">
                  {student.guardianPhone}
                </a>
              </div>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Toutes les Matières inscrites :</span>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {(student.subjects || []).map((subj, idx) => (
                  <span key={idx} className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded text-[11px]">
                    {subj}
                  </span>
                ))}
              </div>
            </div>
            {(student.schoolAttended || student.etablissementFrequente) && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Établissement fréquenté :</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{student.schoolAttended || student.etablissementFrequente}</span>
              </div>
            )}
          </div>

          {/* GROUPE D'ENCADREMENT COLLECTIF (USER REQUIREMENT) */}
          {student.groupId && (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-indigo-100 dark:border-indigo-900/40">
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded-lg bg-indigo-600 text-white">
                    <Layers className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>Groupe d'Encadrement Collectif :</span>
                      <span className="font-mono text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-100 dark:bg-indigo-900/60 px-1.5 py-0.2 rounded text-[11px]">
                        {student.groupId}
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {student.groupName || studentGroup?.name || 'Encadrement en groupe mutualisé'} · {student.timeSlot || studentGroup?.timeSlot}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                  {studentGroup && (
                    <button
                      onClick={() => {
                        setSelectedGroupForDetail(studentGroup);
                        setIsGroupDetailModalOpen(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>Fiche Groupe ({groupMates.length + 1} él.)</span>
                    </button>
                  )}
                  <button
                    onClick={() => setIsSelectGroupModalOpen(true)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
                    title="Changer de groupe d'encadrement ou retirer de ce groupe"
                  >
                    <Edit className="h-3 w-3" />
                    <span>Changer</span>
                  </button>
                </div>
              </div>

              {/* Fellow students in the same group */}
              <div>
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                  Camarades dans le même groupe ({groupMates.length}) :
                </span>
                {groupMates.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">
                    Aucun autre élève n'est encore associé à cet identifiant de groupe.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {groupMates.map((mate) => (
                      <div
                        key={mate.id}
                        className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 text-xs"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <div className="h-6 w-6 rounded-md bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                            {mate.fullName[0]}
                          </div>
                          <div className="truncate">
                            <span className="font-semibold text-slate-900 dark:text-white block truncate">
                              {mate.fullName}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {mate.matricule} · {mate.level}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`text-[9.5px] px-1.5 py-0.5 rounded font-bold shrink-0 ${
                            mate.tutoringStatus === 'Actif'
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                              : 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {mate.tutoringStatus === 'Actif' ? 'Actif' : 'Arrêté'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* GROUPE D'ENCADREMENT : Cas où l'élève n'est pas encore en groupe */}
          {!student.groupId && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    Groupe d'Encadrement Collectif
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Cet élève est actuellement en encadrement individuel (aucun groupe mutualisé assigné).
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsSelectGroupModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer self-start sm:self-auto shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Affecter à un Groupe</span>
              </button>
            </div>
          )}

          {/* FRATRIE / TUTEUR AVEC PLUSIEURS ENFANTS (USER REQUIREMENT) */}
          {siblings.length > 0 && (
            <div className="rounded-xl border border-purple-200 dark:border-purple-800/80 bg-purple-50/50 dark:bg-purple-950/30 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-purple-100 dark:border-purple-900/40">
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded-lg bg-purple-600 text-white">
                    <Users className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>Fratrie Inscrite au Cabinet ({siblings.length + 1} enfants)</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Tuteur : <strong>{student.guardianName}</strong> · Tél : <span className="font-mono">{student.guardianPhone}</span>
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setFamilyPaymentTargetParent({
                      guardianName: student.guardianName,
                      guardianPhone: student.guardianPhone,
                      studentIds: [student.id, ...siblings.map((s) => s.id)],
                    });
                    setIsNewPaymentModalOpen(true);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Émettre un Reçu Groupé Famille</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {siblings.map((sib) => (
                  <div
                    key={sib.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">
                        {sib.fullName}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {sib.matricule} · {sib.level}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 text-[11px]">
                      {(sib?.monthlyFee ?? 0).toLocaleString()} FCFA
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Chained Relational Entities (Tabs) */}
          <div>
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Historique Chaîné & Suivi Relationnel
              </h3>

              <div className="inline-flex flex-wrap rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
                <button
                  onClick={() => setActiveSubTab('pedagogy')}
                  className={`px-3 py-1 rounded-md font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                    activeSubTab === 'pedagogy'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BookOpenCheck className="h-3.5 w-3.5" />
                  <span>Suivi Pédagogique ({studentFollowUps.length})</span>
                </button>
                <button
                  onClick={() => setActiveSubTab('tutors')}
                  className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    activeSubTab === 'tutors'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Encadreurs ({isPrimary ? (primaryTutor ? 1 : 0) : subjectCoverage.filter((s) => s.isAssigned).length})
                </button>
                <button
                  onClick={() => setActiveSubTab('payments')}
                  className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    activeSubTab === 'payments'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Paiements ({studentPayments.length})
                </button>
                <button
                  onClick={() => setActiveSubTab('supplies')}
                  className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    activeSubTab === 'supplies'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Achats Boutique ({studentSupplies.length})
                </button>
                <button
                  onClick={() => setActiveSubTab('exams')}
                  className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    activeSubTab === 'exams'
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Concours ({studentExams.length})
                </button>
              </div>
            </div>

            <div className="mt-3">
              {/* Suivi Pédagogique SubTab */}
              {activeSubTab === 'pedagogy' && (
                <StudentPedagogicalSection student={student} />
              )}

              {/* Tutors Planning SubTab */}
              {activeSubTab === 'tutors' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pb-1">
                    <span>
                      Charge d'encadrement : <strong>{weeklySessions} séances par semaine</strong> (1h 30mn par séance = {formatSessionHours(weeklyHours)}/sem.)
                    </span>
                    <button
                      type="button"
                      onClick={handleOpenAssignModal}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      + Nouvelle affectation
                    </button>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 overflow-hidden">
                    {subjectCoverage.map((item) => (
                      <div
                        key={item.subject}
                        className="p-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          {item.tutorAvatar ? (
                            <img
                              src={item.tutorAvatar}
                              alt={item.tutorName}
                              className="h-10 w-10 rounded-full object-cover ring-2 ring-indigo-500/20"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-400">
                              <User className="h-5 w-5" />
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {item.subject}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                  item.isAssigned
                                    ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {item.isAssigned ? 'Couvert' : 'Non couvert'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.isAssigned ? (
                                <>
                                  Encadreur responsable : <strong>{item.tutorName}</strong> ({item.tutorMatricule}) · Téléphone : {item.tutorPhone}
                                </>
                              ) : (
                                <span>Aucun encadreur attribué pour cette matière.</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold block">
                            {isPrimary ? 'Socle Primaire' : '2 séances / sem.'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {isPrimary ? '1h30 / séance' : 'soit 3h00 / semaine'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Payments SubTab */}
              {activeSubTab === 'payments' && (
                <div className="space-y-3">
                  {/* BANDEAU COMPTABILITÉ DÉCOUPLÉE */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                    <div className="p-2 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 uppercase">
                          Compte Frais d'Inscription
                        </span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${inscriptionBadge.badgeClass}`}>
                          {inscriptionBadge.label}
                        </span>
                      </div>
                      <div className="font-mono font-bold text-xs text-slate-900 dark:text-white mt-1">
                        {totalInscriptionPaid.toLocaleString()} / {(inscriptionAccount?.due ?? 10000).toLocaleString()} FCFA
                      </div>
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Reste dû : {inscriptionRemaining.toLocaleString()} FCFA · <span className="italic">Admission</span>
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 uppercase">
                          Compte Frais d'Encadrement
                        </span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${encadrementBadge.badgeClass}`}>
                          {encadrementBadge.label}
                        </span>
                      </div>
                      <div className="font-mono font-bold text-xs text-slate-900 dark:text-white mt-1">
                        {totalEncadrementPaid.toLocaleString()} / {(encadrementAccount?.due ?? student.monthlyFee).toLocaleString()} FCFA
                      </div>
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Reste dû : {encadrementRemaining.toLocaleString()} FCFA · <span className="font-mono">{encadrementSchedule.statusDetailLabel}</span>
                      </div>
                    </div>
                  </div>

                  {studentPayments.length === 0 ? (
                    <div className="text-center py-6 text-xs text-slate-400">
                      Aucun reçu de paiement enregistré directement pour cet élève.
                    </div>
                  ) : (
                    studentPayments.map((p) => {
                      const isInsc = isInscriptionCategory(p.category);
                      const isEncad = isEncadrementCategory(p.category);
                      const coveredKey = getPaymentCoveredMonthKey(p);
                      const coveredLabel = formatPaymentCoveredMonthLabel(p);

                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 hover:border-emerald-500/30 transition-colors"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-xs text-slate-900 dark:text-white">
                                {p.receiptNumber}
                              </span>
                              <span
                                className={`text-[9px] px-2 py-0.5 rounded-full font-bold border ${
                                  isInsc
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                                    : isEncad
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60'
                                    : 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-300 dark:border-purple-700/60'
                                }`}
                              >
                                {isInsc
                                  ? 'Frais d\'Inscription'
                                  : isEncad
                                  ? 'Frais d\'Encadrement'
                                  : p.category}
                              </span>
                              {coveredKey && (
                                <span className="inline-flex items-center gap-1 text-[9.5px] px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/70 font-bold">
                                  <Calendar className="h-2.5 w-2.5 shrink-0" />
                                  <span>Mois réglé : {coveredLabel}</span>
                                </span>
                              )}
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-mono">
                                {p.paymentMethod}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {p.paymentDate} · Caissier : {p.cashierName}
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400">
                              {(p?.amount ?? 0).toLocaleString()} FCFA
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setHistoryTarget({ type: 'payment', record: p })}
                                className="p-1 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                                title="Voir l'historique des modifications"
                                aria-label={`Historique du reçu ${p.receiptNumber}`}
                              >
                                <History className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setSelectedReceipt(p)}
                                className="p-1 rounded text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                                title="Aperçu / Imprimer le reçu"
                              >
                                <FileText className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setPaymentToDelete(p)}
                                className="p-1 rounded text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                                title="Supprimer ce paiement"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Supplies SubTab */}
              {activeSubTab === 'supplies' && (
                <div className="space-y-2">
                  {studentSupplies.length === 0 ? (
                    <div className="text-center py-6 text-xs text-slate-400">
                      Aucun achat de fourniture enregistré pour cet élève.
                    </div>
                  ) : (
                    studentSupplies.map((sale) => (
                      <div
                        key={sale.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-slate-900 dark:text-white">
                            {sale.saleNumber} ({sale.saleDate})
                          </span>
                          <span className="font-mono font-bold text-xs text-amber-600 dark:text-amber-400">
                            {(sale?.totalAmount ?? 0).toLocaleString()} FCFA
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          {(sale?.items || []).map((it) => `${it.itemName || 'Article'} (x${it.quantity || 1})`).join(', ')}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Vente validée par : {sale.agentName} ({sale.agentRole})
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Exams SubTab */}
              {activeSubTab === 'exams' && (
                <div className="space-y-2">
                  {studentExams.length === 0 ? (
                    <div className="text-center py-6 text-xs text-slate-400">
                      Aucun dossier de concours associé pour cet élève.
                    </div>
                  ) : (
                    studentExams.map((ex) => (
                      <div
                        key={ex.id}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850"
                      >
                        <div>
                          <div className="font-bold text-xs text-slate-900 dark:text-white">
                            {ex.dossierNumber} · {ex.examType}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {ex.examBatch} · Géré par : {ex.agentName}
                          </div>
                        </div>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                          ex.status === 'Validé'
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                            : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400'
                        }`}>
                          {ex.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850">
          <button
            onClick={() => {
              onClose();
              setSelectedStudentForStop(student);
              setIsStopTutoringModalOpen(true);
            }}
            className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
          >
            Gérer Statut Arrêt / Réactivation
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onClose();
                handleOpenAssignModal();
              }}
              className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold text-xs hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Affecter Encadreur</span>
            </button>
            <button
              onClick={() => {
                onClose();
                setEditingStudent(student);
                setIsNewStudentModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Edit className="h-3.5 w-3.5" />
              <span>Modifier Dossier</span>
            </button>
            <button
              onClick={() => {
                onClose();
                setIsNewPaymentModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-sm transition-colors cursor-pointer"
            >
              Encaisser Scolarité
            </button>
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>

      {/* Modal Affectation à un groupe */}
      <SelectGroupForStudentModal
        isOpen={isSelectGroupModalOpen}
        onClose={() => setIsSelectGroupModalOpen(false)}
        student={student}
      />

      {/* Confirmation de suppression du paiement */}
      <ConfirmDeleteModal
        isOpen={!!paymentToDelete}
        title="Supprimer ce paiement ?"
        message={
          paymentToDelete
            ? `Êtes-vous certain de vouloir supprimer le paiement N° ${paymentToDelete.receiptNumber || 'N/A'} (${(paymentToDelete?.amount ?? 0).toLocaleString()} FCFA) pour ${student?.fullName || 'l\'élève'} ? Cette action réajustera son solde restant et son statut de paiement.`
            : ''
        }
        isDeleting={isDeletingPayment}
        onClose={() => setPaymentToDelete(null)}
        onConfirm={async () => {
          if (!paymentToDelete) return;
          setIsDeletingPayment(true);
          try {
            await deletePayment(paymentToDelete.id);
            setPaymentToDelete(null);
          } finally {
            setIsDeletingPayment(false);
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
