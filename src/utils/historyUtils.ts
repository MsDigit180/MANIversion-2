import {
  Agent,
  CashLoan,
  Expense,
  FormationEnrollment,
  ModificationActionType,
  ModificationChange,
  ModificationLogEntry,
  PaymentReceipt,
  SalaryPayment,
  Student,
} from '../types';
import { getCurrentFrenchDateTime } from './dateUtils';

export const MAX_MODIFICATION_HISTORY = 50;

export interface HistoryActor {
  id: string;
  fullName: string;
  role: string;
  avatar?: string;
}

export const createModificationEntry = (params: {
  actor: Pick<Agent, 'id' | 'fullName' | 'role' | 'avatar'> | HistoryActor;
  action: ModificationActionType;
  summary: string;
  changes?: ModificationChange[];
  timestamp?: string;
  isoDate?: string;
}): ModificationLogEntry => {
  const nowIso = params.isoDate || new Date().toISOString();
  return {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: params.timestamp || getCurrentFrenchDateTime(),
    isoDate: nowIso,
    action: params.action,
    summary: params.summary,
    ...(params.changes && params.changes.length > 0 ? { changes: params.changes } : {}),
    agentId: params.actor.id,
    agentName: params.actor.fullName,
    agentRole: params.actor.role,
    ...(params.actor.avatar ? { agentAvatar: params.actor.avatar } : {}),
  };
};

export const appendModificationHistory = (
  existing: ModificationLogEntry[] | undefined,
  entry: ModificationLogEntry
): ModificationLogEntry[] => {
  const list = Array.isArray(existing) ? [...existing] : [];
  list.push(entry);
  if (list.length <= MAX_MODIFICATION_HISTORY) {
    return list;
  }
  // Keep initial entry + most recent entries to stay bounded in Firestore
  return [list[0], ...list.slice(-(MAX_MODIFICATION_HISTORY - 1))];
};

export const formatHistoryCurrency = (val: unknown): string => {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0 FCFA';
  return `${num.toLocaleString('fr-FR')} FCFA`;
};

const normalizeScalar = (val: unknown): string => {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val)) {
    return val.map((v) => String(v ?? '').trim()).filter(Boolean).join(', ');
  }
  return String(val).trim();
};

export const buildStudentChanges = (
  before: Partial<Student>,
  after: Partial<Student>
): ModificationChange[] => {
  const changes: ModificationChange[] = [];

  const checkText = (field: string, label: string, prevVal: unknown, nextVal: unknown) => {
    const oldNorm = normalizeScalar(prevVal);
    const newNorm = normalizeScalar(nextVal);
    if (oldNorm !== newNorm) {
      changes.push({
        field,
        label,
        oldValue: oldNorm || 'Non renseigné',
        newValue: newNorm || 'Non renseigné',
      });
    }
  };

  const checkNumber = (
    field: string,
    label: string,
    prevVal: unknown,
    nextVal: unknown,
    isCurrency = true
  ) => {
    const oldNum = Number(prevVal ?? 0);
    const newNum = Number(nextVal ?? 0);
    if (oldNum !== newNum) {
      changes.push({
        field,
        label,
        oldValue: isCurrency ? formatHistoryCurrency(oldNum) : String(oldNum),
        newValue: isCurrency ? formatHistoryCurrency(newNum) : String(newNum),
      });
    }
  };

  if ('fullName' in after) checkText('fullName', 'Nom complet', before.fullName, after.fullName);
  if ('gender' in after) checkText('gender', 'Genre', before.gender, after.gender);
  if ('promotion' in after) checkText('promotion', 'Promotion', before.promotion, after.promotion);
  if ('stream' in after) checkText('stream', 'Cycle', before.stream, after.stream);
  if ('level' in after) checkText('level', 'Niveau / Classe', before.level, after.level);
  if ('subjects' in after) checkText('subjects', 'Matières', before.subjects, after.subjects);
  if ('sessionsPerWeek' in after) {
    checkNumber('sessionsPerWeek', 'Séances / semaine', before.sessionsPerWeek, after.sessionsPerWeek, false);
  }
  if ('guardianName' in after) checkText('guardianName', 'Parent / Tuteur', before.guardianName, after.guardianName);
  if ('guardianPhone' in after) checkText('guardianPhone', 'Téléphone parent', before.guardianPhone, after.guardianPhone);
  if ('schoolAttended' in after || 'etablissementFrequente' in after) {
    checkText(
      'schoolAttended',
      'Établissement fréquenté',
      before.schoolAttended || before.etablissementFrequente,
      after.schoolAttended || after.etablissementFrequente
    );
  }
  if ('serviceStartDate' in after) {
    checkText('serviceStartDate', 'Début de prestation', before.serviceStartDate, after.serviceStartDate);
  }

  const prevEncDue = before.encadrement?.due ?? before.monthlyFee ?? 0;
  const nextEncDue = after.encadrement?.due ?? after.monthlyFee;
  if (nextEncDue !== undefined) {
    checkNumber('monthlyFee', "Frais d'encadrement dus", prevEncDue, nextEncDue, true);
  }

  const prevEncPaid = before.encadrement?.paid ?? before.paidAmount ?? 0;
  const nextEncPaid = after.encadrement?.paid ?? after.paidAmount;
  if (nextEncPaid !== undefined) {
    checkNumber('paidAmount', "Frais d'encadrement payés", prevEncPaid, nextEncPaid, true);
  }

  if (after.inscription) {
    checkNumber('inscription.due', "Frais d'inscription dus", before.inscription?.due ?? 0, after.inscription.due ?? 0, true);
    checkNumber('inscription.paid', "Frais d'inscription payés", before.inscription?.paid ?? 0, after.inscription.paid ?? 0, true);
  }

  if ('paymentStatus' in after) {
    checkText('paymentStatus', 'Statut financier', before.paymentStatus, after.paymentStatus);
  }
  if ('tutoringStatus' in after) {
    checkText('tutoringStatus', "Statut d'encadrement", before.tutoringStatus, after.tutoringStatus);
  }
  if ('groupName' in after || 'groupId' in after) {
    const prevGroup = before.groupName || before.groupId || 'Individuel';
    const nextGroup = after.groupName || after.groupId || 'Individuel';
    if (prevGroup !== nextGroup) {
      changes.push({
        field: 'groupId',
        label: "Groupe d'encadrement",
        oldValue: prevGroup,
        newValue: nextGroup,
      });
    }
  }
  if ('timeSlot' in after) checkText('timeSlot', 'Créneau horaire', before.timeSlot, after.timeSlot);
  if ('notes' in after) checkText('notes', 'Observations / Notes', before.notes, after.notes);

  return changes;
};

export const buildExpenseChanges = (
  before: Partial<Expense>,
  after: Partial<Expense>
): ModificationChange[] => {
  const changes: ModificationChange[] = [];

  const checkText = (field: string, label: string, prevVal: unknown, nextVal: unknown) => {
    const oldNorm = normalizeScalar(prevVal);
    const newNorm = normalizeScalar(nextVal);
    if (oldNorm !== newNorm) {
      changes.push({
        field,
        label,
        oldValue: oldNorm || 'Non renseigné',
        newValue: newNorm || 'Non renseigné',
      });
    }
  };

  if ('title' in after) checkText('title', 'Libellé', before.title, after.title);
  if ('category' in after) checkText('category', 'Catégorie', before.category, after.category);
  if ('amount' in after && Number(before.amount ?? 0) !== Number(after.amount ?? 0)) {
    changes.push({
      field: 'amount',
      label: 'Montant',
      oldValue: formatHistoryCurrency(before.amount ?? 0),
      newValue: formatHistoryCurrency(after.amount ?? 0),
    });
  }
  if ('paymentMethod' in after) {
    checkText('paymentMethod', 'Mode de règlement', before.paymentMethod, after.paymentMethod);
  }
  if ('expenseDate' in after) {
    checkText('expenseDate', 'Date de dépense', before.expenseDate, after.expenseDate);
  }
  if ('beneficiary' in after) {
    checkText('beneficiary', 'Bénéficiaire', before.beneficiary, after.beneficiary);
  }
  if ('notes' in after) checkText('notes', 'Notes', before.notes, after.notes);

  return changes;
};

const getSyntheticCreationEntry = (params: {
  id: string;
  timestamp: string;
  summary: string;
  changes?: ModificationChange[];
  agentId?: string;
  agentName?: string;
  agentRole?: string;
  agentAvatar?: string;
}): ModificationLogEntry => ({
  id: `legacy-init-${params.id}`,
  timestamp: params.timestamp || 'Date non précisée',
  action: 'Création',
  summary: params.summary,
  changes: params.changes,
  agentId: params.agentId || 'legacy',
  agentName: params.agentName || 'Agent du Centre',
  agentRole: params.agentRole || 'Administration',
  agentAvatar: params.agentAvatar,
});

export const resolveStudentHistory = (student: Student): {
  entries: ModificationLogEntry[];
  hasSyntheticLegacy: boolean;
} => {
  const stored = Array.isArray(student.modificationHistory) ? [...student.modificationHistory] : [];
  const hasCreation = stored.some((e) => e.action === 'Création');
  let hasSyntheticLegacy = false;

  if (!hasCreation) {
    hasSyntheticLegacy = true;
    stored.unshift(
      getSyntheticCreationEntry({
        id: student.id,
        timestamp: student.enrollmentDate || student.serviceStartDate || 'Date inconnue',
        summary: `Inscription initiale de ${student.fullName} (${student.level} · ${student.stream})`,
        changes: [
          {
            field: 'monthlyFee',
            label: "Frais d'encadrement",
            newValue: formatHistoryCurrency(student.encadrement?.due ?? student.monthlyFee ?? 0),
          },
          {
            field: 'inscription',
            label: "Frais d'inscription",
            newValue: formatHistoryCurrency(student.inscription?.due ?? 10000),
          },
        ],
        agentId: student.agentId,
        agentName: student.agentName,
        agentRole: student.agentRole,
        agentAvatar: student.agentAvatar,
      })
    );
  }

  return {
    entries: [...stored].reverse(),
    hasSyntheticLegacy,
  };
};

export const resolvePaymentHistory = (payment: PaymentReceipt): {
  entries: ModificationLogEntry[];
  hasSyntheticLegacy: boolean;
} => {
  const stored = Array.isArray(payment.modificationHistory) ? [...payment.modificationHistory] : [];
  const hasCreation = stored.some((e) => e.action === 'Création');
  let hasSyntheticLegacy = false;

  if (!hasCreation) {
    hasSyntheticLegacy = true;
    const changes: ModificationChange[] = [
      {
        field: 'amount',
        label: 'Montant net encaissé',
        newValue: formatHistoryCurrency(payment.amount),
      },
      {
        field: 'paymentMethod',
        label: 'Mode de paiement',
        newValue: payment.paymentMethod,
      },
    ];
    if ((payment.discountAmount ?? 0) > 0) {
      changes.push({
        field: 'discountAmount',
        label: 'Remise accordée',
        newValue: formatHistoryCurrency(payment.discountAmount),
      });
    }
    stored.unshift(
      getSyntheticCreationEntry({
        id: payment.id,
        timestamp: payment.paymentDate,
        summary: `Encaissement ${payment.receiptNumber} (${payment.category}) pour ${payment.studentName}`,
        changes,
        agentId: payment.agentId,
        agentName: payment.agentName,
        agentRole: payment.agentRole,
        agentAvatar: payment.agentAvatar,
      })
    );
  }

  return {
    entries: [...stored].reverse(),
    hasSyntheticLegacy,
  };
};

export const resolveExpenseHistory = (expense: Expense): {
  entries: ModificationLogEntry[];
  hasSyntheticLegacy: boolean;
} => {
  const stored = Array.isArray(expense.modificationHistory) ? [...expense.modificationHistory] : [];
  const hasCreation = stored.some((e) => e.action === 'Création');
  let hasSyntheticLegacy = false;

  if (!hasCreation) {
    hasSyntheticLegacy = true;
    stored.unshift(
      getSyntheticCreationEntry({
        id: expense.id,
        timestamp: expense.expenseDate,
        summary: `Enregistrement de la dépense ${expense.expenseNumber} · ${expense.title}`,
        changes: [
          {
            field: 'amount',
            label: 'Montant',
            newValue: formatHistoryCurrency(expense.amount),
          },
          {
            field: 'category',
            label: 'Catégorie',
            newValue: expense.category,
          },
          {
            field: 'paymentMethod',
            label: 'Mode de règlement',
            newValue: expense.paymentMethod,
          },
        ],
        agentId: expense.agentId,
        agentName: expense.agentName,
        agentRole: expense.agentRole,
        agentAvatar: expense.agentAvatar,
      })
    );
  }

  return {
    entries: [...stored].reverse(),
    hasSyntheticLegacy,
  };
};

export const resolveSalaryHistory = (salary: SalaryPayment): {
  entries: ModificationLogEntry[];
  hasSyntheticLegacy: boolean;
} => {
  const stored = Array.isArray(salary.modificationHistory) ? [...salary.modificationHistory] : [];
  const hasCreation = stored.some((e) => e.action === 'Création');
  let hasSyntheticLegacy = false;

  if (!hasCreation) {
    hasSyntheticLegacy = true;
    stored.unshift(
      getSyntheticCreationEntry({
        id: salary.id,
        timestamp: salary.paymentDate,
        summary: `Versement salaire ${salary.paymentNumber} à ${salary.tutorName} (${salary.month})`,
        changes: [
          {
            field: 'amount',
            label: 'Montant versé',
            newValue: formatHistoryCurrency(salary.amount),
          },
          {
            field: 'paymentMethod',
            label: 'Mode de paiement',
            newValue: salary.paymentMethod,
          },
        ],
        agentId: salary.agentId,
        agentName: salary.agentName,
        agentRole: salary.agentRole,
        agentAvatar: salary.agentAvatar,
      })
    );
  }

  return {
    entries: [...stored].reverse(),
    hasSyntheticLegacy,
  };
};

export const resolveCashLoanHistory = (loan: CashLoan): {
  entries: ModificationLogEntry[];
  hasSyntheticLegacy: boolean;
} => {
  const stored = Array.isArray(loan.modificationHistory) ? [...loan.modificationHistory] : [];
  const hasCreation = stored.some((e) => e.action === 'Création');
  let hasSyntheticLegacy = false;

  if (!hasCreation) {
    hasSyntheticLegacy = true;
    const legacyEntries: ModificationLogEntry[] = [
      getSyntheticCreationEntry({
        id: loan.id,
        timestamp: loan.loanDate,
        summary: `Octroi du prêt ${loan.loanNumber} à ${loan.borrowerName}`,
        changes: [
          {
            field: 'principalAmount',
            label: 'Montant prêté',
            newValue: formatHistoryCurrency(loan.principalAmount),
          },
          {
            field: 'reason',
            label: 'Motif',
            newValue: loan.reason,
          },
        ],
        agentId: loan.agentId,
        agentName: loan.agentName,
        agentRole: loan.agentRole,
        agentAvatar: loan.agentAvatar,
      }),
    ];

    (loan.repayments || []).forEach((rep) => {
      legacyEntries.push({
        id: `legacy-rep-${rep.id}`,
        timestamp: rep.repaymentDate,
        action: 'Remboursement',
        summary: `Remise en caisse ${rep.repaymentNumber} (${formatHistoryCurrency(rep.amount)})`,
        changes: [
          {
            field: 'repaymentAmount',
            label: 'Montant remis',
            newValue: formatHistoryCurrency(rep.amount),
          },
          {
            field: 'paymentMethod',
            label: 'Mode',
            newValue: rep.paymentMethod,
          },
        ],
        agentId: rep.agentId,
        agentName: rep.agentName,
        agentRole: rep.agentRole,
      });
    });

    const combined = [...legacyEntries, ...stored];
    return {
      entries: combined.reverse(),
      hasSyntheticLegacy,
    };
  }

  return {
    entries: [...stored].reverse(),
    hasSyntheticLegacy,
  };
};

export const resolveFormationEnrollmentHistory = (enrollment: FormationEnrollment): {
  entries: ModificationLogEntry[];
  hasSyntheticLegacy: boolean;
} => {
  const stored = Array.isArray(enrollment.modificationHistory) ? [...enrollment.modificationHistory] : [];
  const hasCreation = stored.some((e) => e.action === 'Création');
  let hasSyntheticLegacy = false;

  if (!hasCreation) {
    hasSyntheticLegacy = true;
    stored.unshift(
      getSyntheticCreationEntry({
        id: enrollment.id,
        timestamp: enrollment.enrolledAt,
        summary: `Inscription ${enrollment.enrollmentNumber} à la formation ${enrollment.formationCode}`,
        changes: [
          {
            field: 'agreedFee',
            label: 'Tarif convenu',
            newValue: formatHistoryCurrency(enrollment.agreedFee),
          },
          {
            field: 'paidAmount',
            label: 'Montant payé',
            newValue: formatHistoryCurrency(enrollment.paidAmount),
          },
        ],
        agentId: enrollment.agentId,
        agentName: enrollment.agentName,
        agentRole: enrollment.agentRole,
        agentAvatar: enrollment.agentAvatar,
      })
    );
  }

  return {
    entries: [...stored].reverse(),
    hasSyntheticLegacy,
  };
};
