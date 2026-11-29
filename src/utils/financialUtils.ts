import { FinancialAccount, Student, PaymentReceipt, Expense, SalaryPayment, CashLoan } from '../types';
import { addDaysToDate, formatDateToFrench, formatYYYYMMToFrench, parseFlexibleDate } from './dateUtils';

/**
 * RÈGLE MÉTIER CRITIQUE : SÉPARATION DES FLUX FINANCIERS
 * 1. Frais d'inscription (admission / enregistrement uniques)
 * 2. Frais d'encadrement (scolarité / suivi périodiques)
 * 
 * Les deux comptes sont strictement cloisonnés : aucun report ni compensation mutuelle.
 */

export const SERVICE_PERIOD_DAYS = 30;
export const PAYMENT_GRACE_DAYS = 14; // 2 semaines de délai après les 30 jours de prestation
export const TOTAL_PAYMENT_DEADLINE_DAYS = SERVICE_PERIOD_DAYS + PAYMENT_GRACE_DAYS; // 44 jours

export interface StudentPaymentSchedule {
  serviceStartDate: string;
  cycleStartDate?: string;
  cycleMonthLabel?: string;
  dueDate: string; // cycleStartDate + 30 jours
  overdueDate: string; // cycleStartDate + 30 jours + 14 jours (2 semaines)
  daysElapsed: number;
  daysUntilDue: number;
  daysRemainingInGrace: number;
  daysOverdue: number;
  phase: 'paid' | 'in_service' | 'grace_period' | 'overdue';
  paymentStatus: 'A jour' | 'En attente' | 'Partiel' | 'En retard';
  isOverdue: boolean;
  remainingAmount: number;
  statusDetailLabel: string;
  isStoppedExcluded?: boolean;
}

export function getCurrentYearMonth(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function isStudentStopped(student?: Partial<Student> | null): boolean {
  return Boolean(student && student.tutoringStatus && student.tutoringStatus !== 'Actif');
}

/**
 * Calcule la date de début du cycle mensuel de prestation pour un mois donné (YYYY-MM)
 * en conservant le jour d'anniversaire de la date de début de prestation (`anchorDate`).
 * Ex: début le 12/10/2026 -> cycle de Novembre 2026 débute le 12/11/2026.
 */
export function getCycleStartDateForMonth(anchorDate: Date, yearMonth: string): Date {
  const parts = (yearMonth || '').split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (!y || !m || m < 1 || m > 12) {
    return new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
  }
  const anchorYM = `${anchorDate.getFullYear()}-${String(anchorDate.getMonth() + 1).padStart(2, '0')}`;
  if (yearMonth <= anchorYM) {
    return new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
  }
  const daysInTargetMonth = new Date(y, m, 0).getDate();
  const day = Math.min(anchorDate.getDate(), daysInTargetMonth);
  return new Date(y, m - 1, day);
}

function listYearMonthsBetween(startYM: string, endYM: string): string[] {
  if (!startYM || !endYM || endYM < startYM) return [];
  const [sy, sm] = startYM.split('-').map(Number);
  const [ey, em] = endYM.split('-').map(Number);
  if (!sy || !sm || !ey || !em) return [];

  const result: string[] = [];
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 60) {
    result.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return result;
}

export function getPaymentSettledAmount(amount?: number, discountAmount?: number): number {
  return Math.max(0, Number(amount || 0)) + Math.max(0, Number(discountAmount || 0));
}

function getStudentEncadrementPaymentsByMonth(
  student: Partial<Student>,
  payments: PaymentReceipt[]
): { byMonth: Map<string, number>; totalReceiptsPaid: number } {
  const byMonth = new Map<string, number>();
  let totalReceiptsPaid = 0;
  const targetId = student.id;
  const targetName = (student.fullName || '').trim().toLowerCase();

  const addMonthAmount = (monthKey: string | null, amount: number) => {
    if (!monthKey || amount <= 0) return;
    byMonth.set(monthKey, (byMonth.get(monthKey) || 0) + amount);
    totalReceiptsPaid += amount;
  };

  for (const p of payments || []) {
    if (!p || p.status === 'Annulé') continue;
    const parentCovered = getPaymentCoveredMonthKey(p);

    if (Array.isArray(p.studentBreakdown) && p.studentBreakdown.length > 0) {
      for (const item of p.studentBreakdown) {
        if (!item) continue;
        const itemCat = item.category || p.category;
        if (!isEncadrementCategory(itemCat)) continue;

        const matchesId = Boolean(targetId && item.studentId && item.studentId === targetId);
        const matchesName = Boolean(
          targetName && item.studentName && item.studentName.trim().toLowerCase() === targetName
        );
        if (!matchesId && !matchesName) continue;

        const itemMonth =
          normalizeYearMonthString(item.coveredMonth) ||
          normalizeYearMonthString(item.notes) ||
          parentCovered;
        addMonthAmount(itemMonth, getPaymentSettledAmount(item.amount, item.discountAmount));
      }
    } else if (isEncadrementCategory(p.category)) {
      const matchesId = Boolean(targetId && p.studentId && p.studentId === targetId);
      const matchesName = Boolean(
        targetName && p.studentName && p.studentName.trim().toLowerCase() === targetName
      );
      if (!matchesId && !matchesName) continue;

      addMonthAmount(parentCovered, getPaymentSettledAmount(p.amount, p.discountAmount));
    }
  }

  return { byMonth, totalReceiptsPaid };
}

export interface StudentPaymentScheduleOptions {
  payments?: PaymentReceipt[];
  targetMonthYYYYMM?: string;
}

/**
 * RÈGLE DE RETARD DE PAIEMENT (CYCLES MENSUELS) :
 * - Un élève déjà en arrêt (`tutoringStatus !== 'Actif'`) n'est PAS concerné par le recouvrement.
 * - Le paiement est mensuel et chaque cycle débute au jour anniversaire de `serviceStartDate`
 *   (ex: 12/10/2026 pour Octobre, 12/11/2026 pour Novembre, etc.).
 * - Lorsqu'un mois précédent est déjà payé, l'échéance est évaluée à partir du début du cycle
 *   du mois impayé suivant (et non depuis le premier mois déjà réglé).
 * - Un élève actif est considéré "En retard" SI ET SEULEMENT SI :
 *   - Un solde d'encadrement reste dû sur le cycle évalué (`due - paid > 0`), ET
 *   - 30 jours de prestation + 2 semaines (14 jours) de délai = 44 jours se sont écoulés
 *     depuis la date de début de ce cycle impayé.
 */
export function getStudentPaymentSchedule(
  student?: Partial<Student> | null,
  referenceDate: Date = new Date(),
  paidOverride?: number,
  options?: StudentPaymentScheduleOptions
): StudentPaymentSchedule {
  const due = Number(student?.encadrement?.due ?? student?.monthlyFee ?? 0);
  const rawAccountPaid = Number(student?.encadrement?.paid ?? student?.paidAmount ?? 0);

  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const parsedStart =
    parseFlexibleDate(student?.serviceStartDate) ||
    parseFlexibleDate(student?.enrollmentDate) ||
    todayMidnight;

  const anchorStartMidnight = new Date(
    parsedStart.getFullYear(),
    parsedStart.getMonth(),
    parsedStart.getDate()
  );

  const serviceStartDate = formatDateToFrench(anchorStartMidnight);
  const startYM = `${anchorStartMidnight.getFullYear()}-${String(anchorStartMidnight.getMonth() + 1).padStart(2, '0')}`;
  const currentYM = getCurrentYearMonth(todayMidnight);

  if (isStudentStopped(student)) {
    const dueDateObj = addDaysToDate(anchorStartMidnight, SERVICE_PERIOD_DAYS);
    const overdueDateObj = addDaysToDate(anchorStartMidnight, TOTAL_PAYMENT_DEADLINE_DAYS);
    return {
      serviceStartDate,
      cycleStartDate: serviceStartDate,
      cycleMonthLabel: formatYYYYMMToFrench(currentYM),
      dueDate: formatDateToFrench(dueDateObj),
      overdueDate: formatDateToFrench(overdueDateObj),
      daysElapsed: 0,
      daysUntilDue: 0,
      daysRemainingInGrace: 0,
      daysOverdue: 0,
      phase: 'paid',
      paymentStatus: 'A jour',
      isOverdue: false,
      remainingAmount: 0,
      statusDetailLabel: 'Arrêté · Non concerné par le recouvrement',
      isStoppedExcluded: true,
    };
  }

  let evaluatedMonthYM = options?.targetMonthYYYYMM || currentYM;
  let paid =
    paidOverride !== undefined ? Number(paidOverride) : rawAccountPaid;

  if (options?.targetMonthYYYYMM) {
    evaluatedMonthYM = options.targetMonthYYYYMM;
    if (paidOverride !== undefined) {
      paid = Number(paidOverride);
    } else if (options.payments && student) {
      const { byMonth } = getStudentEncadrementPaymentsByMonth(student, options.payments);
      paid = byMonth.get(evaluatedMonthYM) || 0;
    }
  } else if (options?.payments && student) {
    const { byMonth, totalReceiptsPaid } = getStudentEncadrementPaymentsByMonth(
      student,
      options.payments
    );
    const monthsToCheck = listYearMonthsBetween(startYM, currentYM);

    // Si un solde a été saisi directement sur le dossier sans reçu dédié, l'imputer chronologiquement
    let unreceiptedCredit = Math.max(0, rawAccountPaid - totalReceiptsPaid);
    const effectiveByMonth = new Map(byMonth);
    if (unreceiptedCredit > 0 && due > 0) {
      for (const ym of monthsToCheck) {
        if (unreceiptedCredit <= 0) break;
        const already = effectiveByMonth.get(ym) || 0;
        const needed = Math.max(0, due - already);
        if (needed > 0) {
          const applied = Math.min(needed, unreceiptedCredit);
          effectiveByMonth.set(ym, already + applied);
          unreceiptedCredit -= applied;
        }
      }
    }

    if (monthsToCheck.length === 0) {
      // Début de prestation dans un mois futur par rapport à referenceDate
      evaluatedMonthYM = startYM;
      paid = effectiveByMonth.get(startYM) || (paidOverride !== undefined ? Number(paidOverride) : 0);
    } else {
      // Rechercher le premier mois non soldé depuis le début de prestation jusqu'au mois en cours
      let foundUnpaid = false;
      for (const ym of monthsToCheck) {
        const monthPaid = effectiveByMonth.get(ym) || 0;
        if (due > 0 && monthPaid < due) {
          evaluatedMonthYM = ym;
          paid = monthPaid;
          foundUnpaid = true;
          break;
        }
      }
      if (!foundUnpaid) {
        // Tous les mois jusqu'au mois courant sont soldés
        evaluatedMonthYM = currentYM;
        paid = effectiveByMonth.get(currentYM) ?? due;
      }
    }
  } else {
    // Appel sans historique de reçus (ex: aperçu nouvelle inscription avant enregistrement)
    evaluatedMonthYM = startYM;
  }

  const cycleStartMidnight = getCycleStartDateForMonth(anchorStartMidnight, evaluatedMonthYM);
  const cycleStartDate = formatDateToFrench(cycleStartMidnight);
  const cycleMonthLabel = formatYYYYMMToFrench(evaluatedMonthYM);
  const remainingAmount = Math.max(0, due - paid);

  const dueDateObj = addDaysToDate(cycleStartMidnight, SERVICE_PERIOD_DAYS);
  const overdueDateObj = addDaysToDate(cycleStartMidnight, TOTAL_PAYMENT_DEADLINE_DAYS);

  const dueDate = formatDateToFrench(dueDateObj);
  const overdueDate = formatDateToFrench(overdueDateObj);

  const msPerDay = 24 * 60 * 60 * 1000;
  const daysElapsed = Math.floor((todayMidnight.getTime() - cycleStartMidnight.getTime()) / msPerDay);

  if (remainingAmount <= 0 && (due > 0 || paid > 0 || due === 0)) {
    return {
      serviceStartDate,
      cycleStartDate,
      cycleMonthLabel,
      dueDate,
      overdueDate,
      daysElapsed,
      daysUntilDue: 0,
      daysRemainingInGrace: 0,
      daysOverdue: 0,
      phase: 'paid',
      paymentStatus: 'A jour',
      isOverdue: false,
      remainingAmount: 0,
      statusDetailLabel: `Soldé / À jour (${cycleMonthLabel})`,
    };
  }

  // En retard uniquement si 30 jours de prestation + 2 semaines (14 jours) sont dépassés sur le cycle impayé
  if (daysElapsed > TOTAL_PAYMENT_DEADLINE_DAYS) {
    const daysOverdue = daysElapsed - TOTAL_PAYMENT_DEADLINE_DAYS;
    return {
      serviceStartDate,
      cycleStartDate,
      cycleMonthLabel,
      dueDate,
      overdueDate,
      daysElapsed,
      daysUntilDue: 0,
      daysRemainingInGrace: 0,
      daysOverdue,
      phase: 'overdue',
      paymentStatus: 'En retard',
      isOverdue: true,
      remainingAmount,
      statusDetailLabel: `Retard de ${daysOverdue}j (${cycleMonthLabel} · limite ${overdueDate})`,
    };
  }

  // Fenêtre des 2 semaines (entre J+30 et J+44 inclus)
  if (daysElapsed >= SERVICE_PERIOD_DAYS) {
    const daysRemainingInGrace = TOTAL_PAYMENT_DEADLINE_DAYS - daysElapsed;
    const status: 'Partiel' | 'En attente' = paid > 0 ? 'Partiel' : 'En attente';
    return {
      serviceStartDate,
      cycleStartDate,
      cycleMonthLabel,
      dueDate,
      overdueDate,
      daysElapsed,
      daysUntilDue: 0,
      daysRemainingInGrace,
      daysOverdue: 0,
      phase: 'grace_period',
      paymentStatus: status,
      isOverdue: false,
      remainingAmount,
      statusDetailLabel:
        daysRemainingInGrace === 0
          ? `${cycleMonthLabel} · Dernier jour de délai (${overdueDate})`
          : `${cycleMonthLabel} · Délai paiement : ${daysRemainingInGrace}j restant(s)`,
    };
  }

  // Période de prestation en cours (< 30 jours depuis le début du cycle mensuel)
  const daysUntilDue = SERVICE_PERIOD_DAYS - Math.max(0, daysElapsed);
  const status: 'Partiel' | 'En attente' = paid > 0 ? 'Partiel' : 'En attente';
  return {
    serviceStartDate,
    cycleStartDate,
    cycleMonthLabel,
    dueDate,
    overdueDate,
    daysElapsed,
    daysUntilDue,
    daysRemainingInGrace: PAYMENT_GRACE_DAYS,
    daysOverdue: 0,
    phase: 'in_service',
    paymentStatus: status,
    isOverdue: false,
    remainingAmount,
    statusDetailLabel:
      daysElapsed < 0
        ? `${cycleMonthLabel} débute le ${cycleStartDate}`
        : `${cycleMonthLabel} · En cours (J${daysElapsed}/30 · échéance ${dueDate})`,
  };
}

export function computeStudentPaymentStatus(
  student?: Partial<Student> | null,
  referenceDate?: Date,
  payments?: PaymentReceipt[]
): 'A jour' | 'En attente' | 'Partiel' | 'En retard' {
  return getStudentPaymentSchedule(
    student,
    referenceDate,
    undefined,
    payments ? { payments } : undefined
  ).paymentStatus;
}

/**
 * Calcule le statut financier autonome d'un compte (PAID, PENDING, UNPAID)
 */
export function calculateAccountStatus(due?: number, paid?: number): 'PAID' | 'PENDING' | 'UNPAID' {
  const safeDue = Number(due ?? 0);
  const safePaid = Number(paid ?? 0);

  if (safeDue <= 0 && safePaid > 0) return 'PAID';
  if (safePaid >= safeDue && safeDue > 0) return 'PAID';
  if (safePaid > 0) return 'PENDING';
  return 'UNPAID';
}

/**
 * Vérifie si une catégorie de reçu correspond aux frais d'inscription
 */
export function isInscriptionCategory(category?: string | null): boolean {
  if (!category) return false;
  const cat = category.toLowerCase().trim();
  return cat.includes('inscription') || cat.includes('admission') || cat === 'frais d\'inscription';
}

/**
 * Vérifie si une catégorie de reçu correspond aux frais d'encadrement (scolarité périodique)
 */
export function isEncadrementCategory(category?: string | null): boolean {
  if (!category) return false;
  const cat = category.toLowerCase().trim();
  return (
    cat.includes('scolarité') ||
    cat.includes('scolarite') ||
    cat.includes('encadrement') ||
    cat.includes('mensuel') ||
    cat === 'frais d\'encadrement'
  );
}

/**
 * Récupère le compte "Frais d'inscription" d'un élève avec optional chaining sécurisé.
 * Isolation stricte : indépendant de l'encadrement.
 */
export function getInscriptionAccount(student?: Partial<Student> | null): FinancialAccount {
  const due = Number(student?.inscription?.due ?? 10000);
  const paid = Number(student?.inscription?.paid ?? 0);
  const status = student?.inscription?.status || calculateAccountStatus(due, paid);
  return { due, paid, status };
}

/**
 * Récupère le compte "Frais d'encadrement" d'un élève avec optional chaining sécurisé.
 * Isolation stricte : indépendant des frais d'inscription.
 */
export function getEncadrementAccount(student?: Partial<Student> | null): FinancialAccount {
  const due = Number(student?.encadrement?.due ?? student?.monthlyFee ?? 0);
  const paid = Number(student?.encadrement?.paid ?? student?.paidAmount ?? 0);
  const status = student?.encadrement?.status || calculateAccountStatus(due, paid);
  return { due, paid, status };
}

/**
 * Solde restant sur les frais d'inscription (due - paid, minimum 0)
 */
export function getInscriptionBalance(student?: Partial<Student> | null): number {
  const account = getInscriptionAccount(student);
  return Math.max(0, (account?.due ?? 0) - (account?.paid ?? 0));
}

/**
 * Solde restant sur les frais d'encadrement (due - paid, minimum 0)
 */
export function getEncadrementBalance(student?: Partial<Student> | null): number {
  const account = getEncadrementAccount(student);
  return Math.max(0, (account?.due ?? 0) - (account?.paid ?? 0));
}

/**
 * Badge visuel pour l'affichage de l'état d'un compte
 */
export function getFinancialStatusBadge(
  status?: string,
  student?: Partial<Student> | null,
  accountType?: 'inscription' | 'encadrement',
  paidOverride?: number,
  payments?: PaymentReceipt[]
): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  if (accountType === 'encadrement' && student) {
    if (isStudentStopped(student)) {
      return {
        label: 'Hors recouvrement (Arrêt)',
        badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-300 dark:border-slate-700',
        dotClass: 'bg-slate-400',
      };
    }
    const schedule = getStudentPaymentSchedule(
      student,
      new Date(),
      paidOverride,
      payments ? { payments } : undefined
    );
    if (schedule.paymentStatus === 'A jour') {
      return {
        label: 'Soldé (Payé)',
        badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60',
        dotClass: 'bg-emerald-500',
      };
    }
    if (schedule.paymentStatus === 'En retard') {
      return {
        label: `En retard (+${schedule.daysOverdue}j)`,
        badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-700/60',
        dotClass: 'bg-rose-500',
      };
    }
    if (schedule.paymentStatus === 'Partiel') {
      return {
        label: 'Paiement Partiel',
        badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-700/60',
        dotClass: 'bg-amber-500',
      };
    }
    return {
      label: schedule.phase === 'grace_period' ? 'Délai 2 sem. en cours' : 'En attente (30j)',
      badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300 dark:border-sky-700/60',
      dotClass: 'bg-sky-500',
    };
  }

  const normalized = (status || 'UNPAID').toUpperCase();

  if (normalized === 'PAID' || normalized === 'A JOUR') {
    return {
      label: 'Soldé (Payé)',
      badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60',
      dotClass: 'bg-emerald-500',
    };
  }

  if (normalized === 'EN ATTENTE') {
    return {
      label: 'En attente (Dans les délais)',
      badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300 dark:border-sky-700/60',
      dotClass: 'bg-sky-500',
    };
  }

  if (normalized === 'PENDING' || normalized === 'PARTIEL') {
    return {
      label: 'Paiement Partiel',
      badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-700/60',
      dotClass: 'bg-amber-500',
    };
  }

  return {
    label: 'Non Payé (Impayé)',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-700/60',
    dotClass: 'bg-rose-500',
  };
}

/**
 * Informations de badge spécifiques selon le type de compte (Inscription vs Encadrement)
 */
export function getAccountStatusBadgeInfo(
  status?: string,
  accountType?: 'inscription' | 'encadrement',
  student?: Partial<Student> | null,
  paidOverride?: number,
  payments?: PaymentReceipt[]
): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  if (accountType === 'encadrement' && student) {
    if (isStudentStopped(student)) {
      return {
        label: 'Hors recouvr.',
        badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-300 dark:border-slate-700',
        dotClass: 'bg-slate-400',
      };
    }
    const schedule = getStudentPaymentSchedule(
      student,
      new Date(),
      paidOverride,
      payments ? { payments } : undefined
    );
    if (schedule.paymentStatus === 'A jour') {
      return {
        label: 'À jour',
        badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60',
        dotClass: 'bg-emerald-500',
      };
    }
    if (schedule.paymentStatus === 'En retard') {
      return {
        label: 'En retard',
        badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-700/60',
        dotClass: 'bg-rose-500',
      };
    }
    if (schedule.paymentStatus === 'Partiel') {
      return {
        label: 'Partiel',
        badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-700/60',
        dotClass: 'bg-amber-500',
      };
    }
    return {
      label: schedule.phase === 'grace_period' ? 'Délai paiement' : 'En attente',
      badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300 dark:border-sky-700/60',
      dotClass: 'bg-sky-500',
    };
  }

  const normalized = (status || 'UNPAID').toUpperCase();

  if (normalized === 'PAID' || normalized === 'A JOUR') {
    return {
      label: accountType === 'inscription' ? 'Soldé' : 'À jour',
      badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60',
      dotClass: 'bg-emerald-500',
    };
  }

  if (normalized === 'EN ATTENTE') {
    return {
      label: 'En attente',
      badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300 dark:border-sky-700/60',
      dotClass: 'bg-sky-500',
    };
  }

  if (normalized === 'PENDING' || normalized === 'PARTIEL') {
    return {
      label: 'Partiel',
      badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-700/60',
      dotClass: 'bg-amber-500',
    };
  }

  return {
    label: accountType === 'inscription' ? 'Non réglé' : 'En retard',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-700/60',
    dotClass: 'bg-rose-500',
  };
}

// ============================================================================
// TRÉSORERIE : DÉPENSES & CAISSE (Recouvrement - Dépenses)
// ============================================================================

const FRENCH_MONTHS_LIST: Record<string, string> = {
  '01': 'janvier',
  '02': 'février',
  '03': 'mars',
  '04': 'avril',
  '05': 'mai',
  '06': 'juin',
  '07': 'juillet',
  '08': 'août',
  '09': 'septembre',
  '10': 'octobre',
  '11': 'novembre',
  '12': 'décembre',
};

export function isCashPaymentMethod(method?: string | null): boolean {
  if (!method) return false;
  return method.toLowerCase().includes('espèces') || method.toLowerCase().includes('especes');
}

/**
 * Vérifie si une date ou libellé correspond à un filtre mois YYYY-MM
 */
export function matchesTreasuryMonth(
  dateStr?: string | null,
  extraPeriodStr?: string | null,
  monthFilter: string = 'all'
): boolean {
  if (!monthFilter || monthFilter === 'all') return true;
  const [year, monthNum] = monthFilter.split('-');
  if (!year || !monthNum) return true;

  const frenchMonth = FRENCH_MONTHS_LIST[monthNum] || '';
  const dateSafe = (dateStr || '').toLowerCase();
  const extraSafe = (extraPeriodStr || '').toLowerCase();

  return (
    dateSafe.includes(monthFilter) ||
    dateSafe.includes(`${monthNum}/${year}`) ||
    (Boolean(frenchMonth) && dateSafe.includes(`${frenchMonth} ${year}`)) ||
    extraSafe.includes(monthFilter.toLowerCase()) ||
    extraSafe.includes(`${monthNum}/${year}`) ||
    (Boolean(frenchMonth) && extraSafe.includes(`${frenchMonth} ${year}`))
  );
}

export interface ConsolidatedExpenseItem {
  id: string;
  source: 'manual' | 'salaire';
  referenceNumber: string;
  title: string;
  category: string;
  amount: number;
  paymentMethod: string;
  date: string;
  beneficiary?: string;
  notes?: string;
  syncStatus: 'synced' | 'pending';
  agentName: string;
  agentRole: string;
  agentAvatar?: string;
  rawManualExpense?: Expense;
  rawSalaryPayment?: SalaryPayment;
}

export function buildConsolidatedExpenses(
  expenses: Expense[],
  salaryPayments: SalaryPayment[]
): ConsolidatedExpenseItem[] {
  const manualItems: ConsolidatedExpenseItem[] = (expenses || []).map((exp) => ({
    id: exp.id,
    source: 'manual',
    referenceNumber: exp.expenseNumber,
    title: exp.title,
    category: exp.category,
    amount: Number(exp.amount || 0),
    paymentMethod: exp.paymentMethod || 'Espèces',
    date: exp.expenseDate,
    beneficiary: exp.beneficiary,
    notes: exp.notes,
    syncStatus: exp.syncStatus || 'synced',
    agentName: exp.agentName,
    agentRole: exp.agentRole,
    agentAvatar: exp.agentAvatar,
    rawManualExpense: exp,
  }));

  const salaryItems: ConsolidatedExpenseItem[] = (salaryPayments || []).map((sal) => ({
    id: sal.id,
    source: 'salaire',
    referenceNumber: sal.paymentNumber,
    title: `Salaire Encadreur · ${sal.tutorName}`,
    category: `Salaires & Rémunérations (${sal.month})`,
    amount: Number(sal.amount || 0),
    paymentMethod: sal.paymentMethod || 'Espèces',
    date: sal.paymentDate,
    beneficiary: `${sal.tutorName} (${sal.tutorMatricule})`,
    notes: sal.notes,
    syncStatus: sal.syncStatus || 'synced',
    agentName: sal.agentName,
    agentRole: sal.agentRole,
    agentAvatar: sal.agentAvatar,
    rawSalaryPayment: sal,
  }));

  const extractTimestamp = (id: string): number => {
    const match = id.match(/(\d{10,})/);
    return match ? Number(match[1]) : 0;
  };

  return [...manualItems, ...salaryItems].sort((a, b) => extractTimestamp(b.id) - extractTimestamp(a.id));
}

export interface TreasurySummary {
  totalRecovery: number;
  recoveryEncadrement: number;
  recoveryInscription: number;
  recoveryOther: number;
  recoveryCash: number;
  recoveryDigital: number;
  manualExpensesTotal: number;
  salaryExpensesTotal: number;
  totalExpenses: number;
  expensesCash: number;
  expensesDigital: number;
  loansGrantedTotal: number;
  loansRepaidTotal: number;
  outstandingLoansTotal: number;
  loansCashOut: number;
  loansDigitalOut: number;
  loansCashIn: number;
  loansDigitalIn: number;
  activeLoansCount: number;
  netCashBalance: number;
  netPhysicalCash: number;
  netDigitalBalance: number;
  manualExpensesCount: number;
  salaryExpensesCount: number;
}

export function calculateTreasurySummary(
  payments: PaymentReceipt[],
  expenses: Expense[],
  salaryPayments: SalaryPayment[],
  monthFilter: string = 'all',
  cashLoans: CashLoan[] = []
): TreasurySummary {
  const validPayments = (payments || []).filter(
    (p) => p && p.status !== 'Annulé' && matchesTreasuryMonth(p.paymentDate, p.notes, monthFilter)
  );
  const filteredExpenses = (expenses || []).filter(
    (e) => e && matchesTreasuryMonth(e.expenseDate, e.notes, monthFilter)
  );
  const filteredSalaries = (salaryPayments || []).filter(
    (s) => s && matchesTreasuryMonth(s.paymentDate, s.month, monthFilter)
  );

  let totalRecovery = 0;
  let recoveryEncadrement = 0;
  let recoveryInscription = 0;
  let recoveryOther = 0;
  let recoveryCash = 0;
  let recoveryDigital = 0;

  for (const p of validPayments) {
    const amt = Number(p.amount || 0);
    totalRecovery += amt;
    if (isEncadrementCategory(p.category)) {
      recoveryEncadrement += amt;
    } else if (isInscriptionCategory(p.category)) {
      recoveryInscription += amt;
    } else {
      recoveryOther += amt;
    }

    if (isCashPaymentMethod(p.paymentMethod)) {
      recoveryCash += amt;
    } else {
      recoveryDigital += amt;
    }
  }

  let manualExpensesTotal = 0;
  let salaryExpensesTotal = 0;
  let expensesCash = 0;
  let expensesDigital = 0;

  for (const e of filteredExpenses) {
    const amt = Number(e.amount || 0);
    manualExpensesTotal += amt;
    if (isCashPaymentMethod(e.paymentMethod)) {
      expensesCash += amt;
    } else {
      expensesDigital += amt;
    }
  }

  for (const s of filteredSalaries) {
    const amt = Number(s.amount || 0);
    salaryExpensesTotal += amt;
    if (isCashPaymentMethod(s.paymentMethod)) {
      expensesCash += amt;
    } else {
      expensesDigital += amt;
    }
  }

  let loansGrantedTotal = 0;
  let loansRepaidTotal = 0;
  let loansCashOut = 0;
  let loansDigitalOut = 0;
  let loansCashIn = 0;
  let loansDigitalIn = 0;
  let activeLoansCount = 0;

  for (const loan of cashLoans || []) {
    if (!loan) continue;
    if (loan.status !== 'Remboursé' && Number(loan.remainingAmount || 0) > 0) {
      activeLoansCount += 1;
    }

    if (matchesTreasuryMonth(loan.loanDate, loan.notes, monthFilter)) {
      const amt = Number(loan.principalAmount || 0);
      loansGrantedTotal += amt;
      if (isCashPaymentMethod(loan.paymentMethod)) {
        loansCashOut += amt;
      } else {
        loansDigitalOut += amt;
      }
    }

    for (const rep of loan.repayments || []) {
      if (!rep) continue;
      if (matchesTreasuryMonth(rep.repaymentDate, rep.notes, monthFilter)) {
        const repAmt = Number(rep.amount || 0);
        loansRepaidTotal += repAmt;
        if (isCashPaymentMethod(rep.paymentMethod)) {
          loansCashIn += repAmt;
        } else {
          loansDigitalIn += repAmt;
        }
      }
    }
  }

  const totalExpenses = manualExpensesTotal + salaryExpensesTotal;
  const outstandingLoansTotal = Math.max(0, loansGrantedTotal - loansRepaidTotal);
  const netCashBalance = totalRecovery - totalExpenses - loansGrantedTotal + loansRepaidTotal;
  const netPhysicalCash = recoveryCash - expensesCash - loansCashOut + loansCashIn;
  const netDigitalBalance = recoveryDigital - expensesDigital - loansDigitalOut + loansDigitalIn;

  return {
    totalRecovery,
    recoveryEncadrement,
    recoveryInscription,
    recoveryOther,
    recoveryCash,
    recoveryDigital,
    manualExpensesTotal,
    salaryExpensesTotal,
    totalExpenses,
    expensesCash,
    expensesDigital,
    loansGrantedTotal,
    loansRepaidTotal,
    outstandingLoansTotal,
    loansCashOut,
    loansDigitalOut,
    loansCashIn,
    loansDigitalIn,
    activeLoansCount,
    netCashBalance,
    netPhysicalCash,
    netDigitalBalance,
    manualExpensesCount: filteredExpenses.length,
    salaryExpensesCount: filteredSalaries.length,
  };
}

export interface MonthlyCollectionPoint {
  monthKey: string; // YYYY-MM
  shortLabel: string; // e.g. "Nov. 26"
  axisLabel: string; // e.g. "Nov."
  fullLabel: string; // e.g. "Novembre 2026"
  total: number;
  encadrement: number;
  inscription: number;
  other: number;
  receiptCount: number;
  changePercent: number | null;
}

const SHORT_FRENCH_MONTHS = [
  'Janv.',
  'Fév.',
  'Mars',
  'Avr.',
  'Mai',
  'Juin',
  'Juil.',
  'Août',
  'Sept.',
  'Oct.',
  'Nov.',
  'Déc.',
];

const FULL_FRENCH_MONTHS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export function getPaymentYearMonth(payment?: Partial<PaymentReceipt> | null): string | null {
  if (!payment?.paymentDate) return null;
  const parsed = parseFlexibleDate(payment.paymentDate);
  if (parsed) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
  }

  const isoMatch = payment.paymentDate.match(/(\d{4})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;

  const frMatch = payment.paymentDate.match(/(\d{2})\/(\d{4})/);
  if (frMatch) return `${frMatch[2]}-${frMatch[1]}`;

  return null;
}

export function buildMonthlyCollectionsSeries(
  payments: PaymentReceipt[],
  monthsCount: number = 6,
  referenceDate: Date = new Date()
): MonthlyCollectionPoint[] {
  const safeCount = Math.max(1, monthsCount);
  const buckets: MonthlyCollectionPoint[] = [];
  const bucketMap = new Map<string, MonthlyCollectionPoint>();

  for (let offset = safeCount - 1; offset >= 0; offset--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - offset, 1);
    const year = d.getFullYear();
    const monthIndex = d.getMonth();
    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const point: MonthlyCollectionPoint = {
      monthKey,
      axisLabel: SHORT_FRENCH_MONTHS[monthIndex],
      shortLabel: `${SHORT_FRENCH_MONTHS[monthIndex]} ${String(year).slice(-2)}`,
      fullLabel: `${FULL_FRENCH_MONTHS[monthIndex]} ${year}`,
      total: 0,
      encadrement: 0,
      inscription: 0,
      other: 0,
      receiptCount: 0,
      changePercent: null,
    };
    buckets.push(point);
    bucketMap.set(monthKey, point);
  }

  for (const p of payments || []) {
    if (!p || p.status === 'Annulé') continue;
    const amt = Number(p.amount || 0);
    if (amt <= 0) continue;

    let key = getPaymentYearMonth(p);
    if (!key || !bucketMap.has(key)) {
      const matched = buckets.find((b) => matchesTreasuryMonth(p.paymentDate, p.notes, b.monthKey));
      key = matched?.monthKey || null;
    }

    if (!key) continue;
    const target = bucketMap.get(key);
    if (!target) continue;

    target.total += amt;
    target.receiptCount += 1;

    if (isEncadrementCategory(p.category)) {
      target.encadrement += amt;
    } else if (isInscriptionCategory(p.category)) {
      target.inscription += amt;
    } else {
      target.other += amt;
    }
  }

  for (let i = 1; i < buckets.length; i++) {
    const prev = buckets[i - 1].total;
    const curr = buckets[i].total;
    if (prev > 0) {
      buckets[i].changePercent = Math.round(((curr - prev) / prev) * 1000) / 10;
    } else if (curr > 0) {
      buckets[i].changePercent = 100;
    } else {
      buckets[i].changePercent = null;
    }
  }

  return buckets;
}

const FRENCH_MONTH_LOOKUP: Array<{ pattern: RegExp; month: string }> = [
  { pattern: /\bjanv(?:ier)?\.?\b/i, month: '01' },
  { pattern: /\bf[eé]vr?(?:ier)?\.?\b/i, month: '02' },
  { pattern: /\bmars\b/i, month: '03' },
  { pattern: /\bavr(?:il)?\.?\b/i, month: '04' },
  { pattern: /\bmai\b/i, month: '05' },
  { pattern: /\bjuin\b/i, month: '06' },
  { pattern: /\bjuil(?:let)?\.?\b/i, month: '07' },
  { pattern: /\bao[uû]t\b/i, month: '08' },
  { pattern: /\bsept(?:embre)?\.?\b/i, month: '09' },
  { pattern: /\boct(?:obre)?\.?\b/i, month: '10' },
  { pattern: /\bnov(?:embre)?\.?\b/i, month: '11' },
  { pattern: /\bd[eé]c(?:embre)?\.?\b/i, month: '12' },
];

export function normalizeYearMonthString(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Format YYYY-MM
  const isoMatch = trimmed.match(/\b(\d{4})-(0[1-9]|1[0-2])\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}`;
  }

  // Format MM/YYYY
  const slashMatch = trimmed.match(/\b(0[1-9]|1[0-2])\/(\d{4})\b/);
  if (slashMatch) {
    return `${slashMatch[2]}-${slashMatch[1]}`;
  }

  // Format texte français: "Mois de Novembre 2026" ou "Octobre 2026"
  const yearMatch = trimmed.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    for (const entry of FRENCH_MONTH_LOOKUP) {
      if (entry.pattern.test(trimmed)) {
        return `${yearMatch[1]}-${entry.month}`;
      }
    }
  }

  return null;
}

/**
 * Détermine le mois réglé (YYYY-MM) pour un reçu de paiement.
 * Priorité : champ explicite `coveredMonth` > legacy `monthCovered`/`month` > notes ("Mois de ...")
 * > items fratrie > repli sur la date de paiement pour les règlements mensuels d'encadrement.
 */
export function getPaymentCoveredMonthKey(
  payment?: Partial<PaymentReceipt> | null
): string | null {
  if (!payment) return null;

  const explicit =
    normalizeYearMonthString(payment.coveredMonth) ||
    normalizeYearMonthString((payment as any).monthCovered) ||
    normalizeYearMonthString((payment as any).month);
  if (explicit) return explicit;

  const fromNotes = normalizeYearMonthString(payment.notes);
  if (fromNotes) return fromNotes;

  if (Array.isArray(payment.studentBreakdown)) {
    for (const item of payment.studentBreakdown) {
      const fromItem =
        normalizeYearMonthString(item?.coveredMonth) ||
        normalizeYearMonthString(item?.notes);
      if (fromItem) return fromItem;
    }
  }

  const catLower = (payment.category || '').toLowerCase();
  const isMonthly =
    isEncadrementCategory(payment.category) ||
    catLower.includes('mensuel') ||
    catLower.includes('scolarit');

  if (isMonthly) {
    return getPaymentYearMonth(payment);
  }

  return null;
}

export function getPaymentCoveredMonthSortKey(
  payment?: Partial<PaymentReceipt> | null
): string {
  return getPaymentCoveredMonthKey(payment) || getPaymentYearMonth(payment) || '';
}

export function formatPaymentCoveredMonthLabel(
  payment?: Partial<PaymentReceipt> | null
): string {
  const key = getPaymentCoveredMonthKey(payment);
  if (key) return formatYYYYMMToFrench(key);
  if (isInscriptionCategory(payment?.category)) return 'Admission unique';
  return 'Ponctuel';
}

/**
 * Calcule les paiements d'encadrement (scolarité mensuelle) encaissés par élève
 * pour un mois donné (YYYY-MM), en tenant compte des reçus individuels et des reçus groupés famille.
 */
export function getStudentMonthlyPaymentMap(
  students: Partial<Student>[],
  payments: PaymentReceipt[],
  monthYYYYMM: string
): Map<string, number> {
  const paidByStudentId = new Map<string, number>();
  if (!monthYYYYMM) return paidByStudentId;

  const studentById = new Set<string>();
  const studentIdByName = new Map<string, string>();
  for (const st of students || []) {
    if (!st?.id) continue;
    studentById.add(st.id);
    if (st.fullName) {
      studentIdByName.set(st.fullName.trim().toLowerCase(), st.id);
    }
  }

  const addAmount = (studentId: string | undefined, amount: number) => {
    if (!studentId || amount <= 0) return;
    paidByStudentId.set(studentId, (paidByStudentId.get(studentId) || 0) + amount);
  };

  for (const p of payments || []) {
    if (!p || p.status === 'Annulé') continue;
    const parentCovered = getPaymentCoveredMonthKey(p);

    if (Array.isArray(p.studentBreakdown) && p.studentBreakdown.length > 0) {
      for (const item of p.studentBreakdown) {
        if (!item) continue;
        const itemCat = item.category || p.category;
        if (!isEncadrementCategory(itemCat)) continue;
        const itemMonth =
          normalizeYearMonthString(item.coveredMonth) ||
          normalizeYearMonthString(item.notes) ||
          parentCovered;
        if (itemMonth !== monthYYYYMM) continue;
        const targetId =
          (item.studentId && studentById.has(item.studentId) ? item.studentId : undefined) ||
          (item.studentName ? studentIdByName.get(item.studentName.trim().toLowerCase()) : undefined) ||
          item.studentId;
        addAmount(targetId, getPaymentSettledAmount(item.amount, item.discountAmount));
      }
    } else if (isEncadrementCategory(p.category)) {
      if (parentCovered !== monthYYYYMM) continue;
      const targetId =
        (p.studentId && studentById.has(p.studentId) ? p.studentId : undefined) ||
        (p.studentName ? studentIdByName.get(p.studentName.trim().toLowerCase()) : undefined) ||
        p.studentId;
      addAmount(targetId, getPaymentSettledAmount(p.amount, p.discountAmount));
    }
  }

  return paidByStudentId;
}

export interface MonthlyRecoverySummary {
  monthYYYYMM: string;
  monthLabel: string;
  totalDue: number;
  totalCollected: number;
  totalRemaining: number;
  collectionRate: number;
  activeCount: number;
  excludedStoppedCount: number;
  paidCount: number;
  partialCount: number;
  unpaidCount: number;
}

/**
 * Résumé officiel du recouvrement mensuel (frais d'encadrement) pour un mois donné (YYYY-MM).
 * RÈGLE MÉTIER :
 * - Calculé strictement par mois à partir des règlements couvrant ce mois.
 * - Exclut systématiquement tout élève déjà en arrêt (`tutoringStatus !== 'Actif'`).
 */
export function calculateMonthlyRecoverySummary(
  students: Student[],
  payments: PaymentReceipt[],
  monthYYYYMM: string = getCurrentYearMonth()
): MonthlyRecoverySummary {
  const safeStudents = students || [];
  const activeStudents = safeStudents.filter((s) => s && s.tutoringStatus === 'Actif');
  const excludedStoppedCount = safeStudents.filter((s) => s && s.tutoringStatus !== 'Actif').length;
  const monthlyPaidMap = getStudentMonthlyPaymentMap(safeStudents, payments || [], monthYYYYMM);

  let totalDue = 0;
  let totalCollected = 0;
  let totalRemaining = 0;
  let paidCount = 0;
  let partialCount = 0;
  let unpaidCount = 0;

  for (const st of activeStudents) {
    const due = Number(st?.encadrement?.due ?? st?.monthlyFee ?? 0);
    const paid = Number(monthlyPaidMap.get(st.id) || 0);
    const remaining = Math.max(0, due - paid);

    totalDue += due;
    totalCollected += paid;
    totalRemaining += remaining;

    if (due > 0 && paid >= due) {
      paidCount += 1;
    } else if (paid > 0) {
      partialCount += 1;
    } else if (due > 0) {
      unpaidCount += 1;
    }
  }

  const collectionRate = totalDue > 0 ? Math.round((totalCollected / totalDue) * 100) : 100;

  return {
    monthYYYYMM,
    monthLabel: formatYYYYMMToFrench(monthYYYYMM),
    totalDue,
    totalCollected,
    totalRemaining,
    collectionRate,
    activeCount: activeStudents.length,
    excludedStoppedCount,
    paidCount,
    partialCount,
    unpaidCount,
  };
}

export const AUTO_REMINDER_THRESHOLD_DAYS = 30;

export interface AutoReminderStudent {
  student: Student;
  lastPaymentDate: string | null;
  lastPaymentAmount: number;
  lastPaymentCategory: string | null;
  daysSinceLastPayment: number;
  hasPaymentHistory: boolean;
  schedule: StudentPaymentSchedule;
  remainingAmount: number;
  badgeLabel: 'En attente de règlement';
}

/**
 * RELANCE AUTOMATIQUE (> 30 jours) :
 * Identifie les élèves actifs (les élèves en arrêt sont exclus) dont le dernier paiement
 * date de plus de 30 jours (et dont un règlement reste attendu sur le cycle en cours/suivant).
 */
export function getStudentsEligibleForAutoReminder(
  students: Student[],
  payments: PaymentReceipt[],
  referenceDate: Date = new Date()
): AutoReminderStudent[] {
  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const msPerDay = 24 * 60 * 60 * 1000;
  const results: AutoReminderStudent[] = [];

  for (const st of students || []) {
    if (!st || isStudentStopped(st)) continue;

    const due = Number(st?.encadrement?.due ?? st?.monthlyFee ?? 0);
    if (due <= 0) continue;

    const schedule = getStudentPaymentSchedule(st, todayMidnight, undefined, {
      payments: payments || [],
    });

    // Un élève déjà soldé jusqu'au mois courant (ex: avance payée) n'est pas en attente de règlement
    if (schedule.paymentStatus === 'A jour' || schedule.remainingAmount <= 0) {
      continue;
    }

    const targetId = st.id;
    const targetName = (st.fullName || '').trim().toLowerCase();

    let latestEncadrement: { date: Date; amount: number; category: string } | null = null;
    let latestAny: { date: Date; amount: number; category: string } | null = null;

    for (const p of payments || []) {
      if (!p || p.status === 'Annulé') continue;
      const parsedDate = parseFlexibleDate(p.paymentDate);
      if (!parsedDate) continue;
      const payMidnight = new Date(
        parsedDate.getFullYear(),
        parsedDate.getMonth(),
        parsedDate.getDate()
      );

      if (Array.isArray(p.studentBreakdown) && p.studentBreakdown.length > 0) {
        for (const item of p.studentBreakdown) {
          if (!item) continue;
          const matchesId = Boolean(targetId && item.studentId && item.studentId === targetId);
          const matchesName = Boolean(
            targetName && item.studentName && item.studentName.trim().toLowerCase() === targetName
          );
          if (!matchesId && !matchesName) continue;

          const itemCat = item.category || p.category || 'Scolarité Mensuelle';
          const itemAmt = Number(item.amount || 0);
          if (!latestAny || payMidnight.getTime() >= latestAny.date.getTime()) {
            latestAny = { date: payMidnight, amount: itemAmt, category: itemCat };
          }
          if (
            isEncadrementCategory(itemCat) &&
            (!latestEncadrement || payMidnight.getTime() >= latestEncadrement.date.getTime())
          ) {
            latestEncadrement = { date: payMidnight, amount: itemAmt, category: itemCat };
          }
        }
      } else {
        const matchesId = Boolean(targetId && p.studentId && p.studentId === targetId);
        const matchesName = Boolean(
          targetName && p.studentName && p.studentName.trim().toLowerCase() === targetName
        );
        if (!matchesId && !matchesName) continue;

        const payCat = p.category || 'Scolarité Mensuelle';
        const payAmt = Number(p.amount || 0);
        if (!latestAny || payMidnight.getTime() >= latestAny.date.getTime()) {
          latestAny = { date: payMidnight, amount: payAmt, category: payCat };
        }
        if (
          isEncadrementCategory(payCat) &&
          (!latestEncadrement || payMidnight.getTime() >= latestEncadrement.date.getTime())
        ) {
          latestEncadrement = { date: payMidnight, amount: payAmt, category: payCat };
        }
      }
    }

    const bestPayment = latestEncadrement || latestAny;

    let referenceMidnight: Date | null = null;
    let lastPaymentDate: string | null = null;
    let lastPaymentAmount = 0;
    let lastPaymentCategory: string | null = null;
    let hasPaymentHistory = false;

    if (bestPayment) {
      referenceMidnight = bestPayment.date;
      lastPaymentDate = formatDateToFrench(bestPayment.date);
      lastPaymentAmount = bestPayment.amount;
      lastPaymentCategory = bestPayment.category;
      hasPaymentHistory = true;
    } else {
      const startParsed =
        parseFlexibleDate(st.serviceStartDate) || parseFlexibleDate(st.enrollmentDate);
      if (startParsed) {
        referenceMidnight = new Date(
          startParsed.getFullYear(),
          startParsed.getMonth(),
          startParsed.getDate()
        );
      }
    }

    if (!referenceMidnight) continue;

    const daysSinceLastPayment = Math.floor(
      (todayMidnight.getTime() - referenceMidnight.getTime()) / msPerDay
    );

    if (daysSinceLastPayment > AUTO_REMINDER_THRESHOLD_DAYS) {
      results.push({
        student: st,
        lastPaymentDate,
        lastPaymentAmount,
        lastPaymentCategory,
        daysSinceLastPayment,
        hasPaymentHistory,
        schedule,
        remainingAmount: schedule.remainingAmount,
        badgeLabel: 'En attente de règlement',
      });
    }
  }

  return results.sort(
    (a, b) =>
      b.daysSinceLastPayment - a.daysSinceLastPayment ||
      (a.student.fullName || '').localeCompare(b.student.fullName || '')
  );
}

