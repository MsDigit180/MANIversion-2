import React, { useEffect, useMemo } from 'react';
import {
  X,
  History,
  Clock,
  ArrowRight,
  UserCheck,
  Edit3,
  PlusCircle,
  AlertCircle,
  CreditCard,
  RotateCcw,
  Users,
  Info,
} from 'lucide-react';
import {
  CashLoan,
  Expense,
  FormationEnrollment,
  ModificationActionType,
  ModificationLogEntry,
  PaymentReceipt,
  SalaryPayment,
  Student,
  getRoleConfig,
} from '../../types';
import { useApp } from '../../context/AppContext';
import {
  resolveCashLoanHistory,
  resolveExpenseHistory,
  resolveFormationEnrollmentHistory,
  resolvePaymentHistory,
  resolveSalaryHistory,
  resolveStudentHistory,
} from '../../utils/historyUtils';

export type HistoryModalTarget =
  | { type: 'student'; record: Student }
  | { type: 'payment'; record: PaymentReceipt }
  | { type: 'expense'; record: Expense }
  | { type: 'salary'; record: SalaryPayment }
  | { type: 'loan'; record: CashLoan }
  | { type: 'formationEnrollment'; record: FormationEnrollment };

interface RecordHistoryModalProps {
  target: HistoryModalTarget | null;
  onClose: () => void;
}

const ACTION_BADGE_MAP: Record<
  ModificationActionType,
  {
    bg: string;
    text: string;
    border: string;
    dot: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  Création: {
    bg: 'bg-emerald-50 dark:bg-emerald-500/15',
    text: 'text-emerald-700 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-500/30',
    dot: 'bg-emerald-500',
    Icon: PlusCircle,
  },
  Modification: {
    bg: 'bg-indigo-50 dark:bg-indigo-500/15',
    text: 'text-indigo-700 dark:text-indigo-300',
    border: 'border-indigo-200 dark:border-indigo-500/30',
    dot: 'bg-indigo-500',
    Icon: Edit3,
  },
  Statut: {
    bg: 'bg-amber-50 dark:bg-amber-500/15',
    text: 'text-amber-700 dark:text-amber-300',
    border: 'border-amber-200 dark:border-amber-500/30',
    dot: 'bg-amber-500',
    Icon: AlertCircle,
  },
  Affectation: {
    bg: 'bg-purple-50 dark:bg-purple-500/15',
    text: 'text-purple-700 dark:text-purple-300',
    border: 'border-purple-200 dark:border-purple-500/30',
    dot: 'bg-purple-500',
    Icon: Users,
  },
  Paiement: {
    bg: 'bg-teal-50 dark:bg-teal-500/15',
    text: 'text-teal-700 dark:text-teal-300',
    border: 'border-teal-200 dark:border-teal-500/30',
    dot: 'bg-teal-500',
    Icon: CreditCard,
  },
  Remboursement: {
    bg: 'bg-sky-50 dark:bg-sky-500/15',
    text: 'text-sky-700 dark:text-sky-300',
    border: 'border-sky-200 dark:border-sky-500/30',
    dot: 'bg-sky-500',
    Icon: RotateCcw,
  },
  Annulation: {
    bg: 'bg-rose-50 dark:bg-rose-500/15',
    text: 'text-rose-700 dark:text-rose-300',
    border: 'border-rose-200 dark:border-rose-500/30',
    dot: 'bg-rose-500',
    Icon: AlertCircle,
  },
};

const getInitials = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const RecordHistoryModal: React.FC<RecordHistoryModalProps> = ({
  target,
  onClose,
}) => {
  const {
    students,
    payments,
    expenses,
    salaryPayments,
    cashLoans,
    formationEnrollments,
  } = useApp();

  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, onClose]);

  const resolved = useMemo<{
    categoryLabel: string;
    title: string;
    reference: string;
    subtitle: string;
    entries: ModificationLogEntry[];
    hasSyntheticLegacy: boolean;
  } | null>(() => {
    if (!target) return null;

    switch (target.type) {
      case 'student': {
        const live = students.find((s) => s.id === target.record.id) || target.record;
        const { entries, hasSyntheticLegacy } = resolveStudentHistory(live);
        return {
          categoryLabel: 'Inscription Élève',
          title: live.fullName,
          reference: live.matricule,
          subtitle: `${live.level} · ${live.stream} · Statut : ${live.tutoringStatus}`,
          entries,
          hasSyntheticLegacy,
        };
      }
      case 'payment': {
        const live = payments.find((p) => p.id === target.record.id) || target.record;
        const { entries, hasSyntheticLegacy } = resolvePaymentHistory(live);
        return {
          categoryLabel: 'Entrée de Caisse (Reçu)',
          title: live.studentName,
          reference: live.receiptNumber,
          subtitle: `${live.category} · ${(live.amount ?? 0).toLocaleString('fr-FR')} FCFA · ${live.paymentMethod}`,
          entries,
          hasSyntheticLegacy,
        };
      }
      case 'expense': {
        const live = expenses.find((e) => e.id === target.record.id) || target.record;
        const { entries, hasSyntheticLegacy } = resolveExpenseHistory(live);
        return {
          categoryLabel: 'Dépense de Caisse',
          title: live.title,
          reference: live.expenseNumber,
          subtitle: `${live.category} · -${(live.amount ?? 0).toLocaleString('fr-FR')} FCFA · ${live.paymentMethod}`,
          entries,
          hasSyntheticLegacy,
        };
      }
      case 'salary': {
        const live = salaryPayments.find((s) => s.id === target.record.id) || target.record;
        const { entries, hasSyntheticLegacy } = resolveSalaryHistory(live);
        return {
          categoryLabel: 'Versement Salaire',
          title: live.tutorName,
          reference: live.paymentNumber,
          subtitle: `${live.month} · -${(live.amount ?? 0).toLocaleString('fr-FR')} FCFA · ${live.paymentMethod}`,
          entries,
          hasSyntheticLegacy,
        };
      }
      case 'loan': {
        const live = cashLoans.find((l) => l.id === target.record.id) || target.record;
        const { entries, hasSyntheticLegacy } = resolveCashLoanHistory(live);
        return {
          categoryLabel: 'Prêt de Caisse',
          title: live.borrowerName,
          reference: live.loanNumber,
          subtitle: `${(live.principalAmount ?? 0).toLocaleString('fr-FR')} FCFA · ${live.status}`,
          entries,
          hasSyntheticLegacy,
        };
      }
      case 'formationEnrollment': {
        const live =
          formationEnrollments.find((fe) => fe.id === target.record.id) || target.record;
        const { entries, hasSyntheticLegacy } = resolveFormationEnrollmentHistory(live);
        return {
          categoryLabel: 'Inscription Formation',
          title: live.participantName,
          reference: live.enrollmentNumber,
          subtitle: `${live.formationCode} · ${live.formationTitle}`,
          entries,
          hasSyntheticLegacy,
        };
      }
    }
  }, [
    target,
    students,
    payments,
    expenses,
    salaryPayments,
    cashLoans,
    formationEnrollments,
  ]);

  if (!target || !resolved) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-history-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50 dark:bg-slate-800/80">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
              <History className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {resolved.categoryLabel}
                </span>
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                  {resolved.reference}
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  · {resolved.entries.length} événement{resolved.entries.length > 1 ? 's' : ''}
                </span>
              </div>
              <h3
                id="record-history-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white truncate mt-0.5"
              >
                Historique — {resolved.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {resolved.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l'historique"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Timeline Body */}
        <div className="overflow-y-auto px-6 py-5 space-y-4">
          {resolved.entries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucune modification enregistrée pour cet élément.
            </div>
          ) : (
            <div className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200 dark:before:bg-slate-700">
              {resolved.entries.map((entry, idx) => {
                const badge = ACTION_BADGE_MAP[entry.action] || ACTION_BADGE_MAP.Modification;
                const ActionIcon = badge.Icon;
                const roleCfg = getRoleConfig(entry.agentRole);
                const isLatest = idx === 0;

                return (
                  <div
                    key={entry.id}
                    className={`relative rounded-xl border p-4 transition-colors ${
                      isLatest
                        ? 'border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/30 dark:bg-indigo-950/15'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                    }`}
                  >
                    {/* Timeline dot */}
                    <span
                      className={`absolute -left-[25px] top-5 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white dark:ring-slate-900 ${badge.dot}`}
                    />

                    {/* Top Row: Action + When */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                      >
                        <ActionIcon className="h-3 w-3" />
                        <span>{entry.action}</span>
                      </span>

                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <Clock className="h-3 w-3 text-slate-400" />
                        <span>{entry.timestamp}</span>
                      </div>
                    </div>

                    {/* What changed: Summary */}
                    <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                      {entry.summary}
                    </p>

                    {/* Detailed field diffs */}
                    {entry.changes && entry.changes.length > 0 && (
                      <div className="mt-2.5 rounded-lg border border-slate-200/80 dark:border-slate-700/70 bg-white dark:bg-slate-900/70 divide-y divide-slate-100 dark:divide-slate-800">
                        {entry.changes.map((chg, cIdx) => (
                          <div
                            key={`${entry.id}-chg-${cIdx}`}
                            className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px]"
                          >
                            <span className="font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                              {chg.label}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                              {chg.oldValue && (
                                <>
                                  <span className="rounded bg-rose-50 dark:bg-rose-500/10 px-1.5 py-0.5 text-rose-700 dark:text-rose-300 line-through decoration-rose-400/70">
                                    {chg.oldValue}
                                  </span>
                                  <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                                </>
                              )}
                              {chg.newValue && (
                                <span className="rounded bg-emerald-50 dark:bg-emerald-500/10 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                  {chg.newValue}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Who modified */}
                    <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {entry.agentAvatar ? (
                          <img
                            src={entry.agentAvatar}
                            alt={entry.agentName}
                            className="h-6 w-6 rounded-lg object-cover ring-1 ring-slate-300 dark:ring-slate-600 shrink-0"
                          />
                        ) : (
                          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                            {getInitials(entry.agentName)}
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <UserCheck className="h-3 w-3 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {entry.agentName}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${roleCfg.badgeBg} ${roleCfg.badgeText} ${roleCfg.badgeBorder}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${roleCfg.dotColor}`} />
                        <span>{roleCfg.label}</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {resolved.hasSyntheticLegacy && (
            <div className="flex items-start gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Info className="h-3.5 w-3.5 text-indigo-500 shrink-0 mt-0.5" />
              <span>
                L&apos;événement initial a été reconstitué à partir des données d&apos;origine. Toutes les modifications ultérieures sont enregistrées automatiquement avec le détail des champs modifiés.
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 dark:border-slate-800 px-6 py-3 bg-slate-50 dark:bg-slate-800/70 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
