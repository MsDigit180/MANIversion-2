import {
  CashLoan,
  ExamApplication,
  Expense,
  Formation,
  PaymentReceipt,
  PedagogicalFollowUp,
  SalaryPayment,
  SessionSupervision,
  Student,
  SupplySale,
} from '../types';
import { parseFlexibleDate } from './dateUtils';
import { getPaymentCoveredMonthKey } from './financialUtils';

/**
 * Extrait l'année (YYYY) depuis une date ISO, française (DD/MM/YYYY),
 * un mois (YYYY-MM), ou un libellé contenant une année (ex: "Octobre 2025", "Promotion 2024-2025").
 */
export function extractRecordYear(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const parsed = parseFlexibleDate(trimmed);
  if (parsed) {
    return String(parsed.getFullYear());
  }

  // Format YYYY-MM ou YYYY/MM
  const isoPrefixMatch = trimmed.match(/^(20\d{2})[-/]/);
  if (isoPrefixMatch) {
    return isoPrefixMatch[1];
  }

  // Format DD/MM/YYYY ou MM/YYYY
  const slashYearMatch = trimmed.match(/\/(20\d{2})\b/);
  if (slashYearMatch) {
    return slashYearMatch[1];
  }

  // Fallback générique (ex: "Octobre 2025")
  const genericMatch = trimmed.match(/\b(20\d{2})\b/);
  if (genericMatch) {
    return genericMatch[1];
  }

  return null;
}

export function matchesDateYear(rawDate?: string | null, selectedYear: string = 'all'): boolean {
  if (!selectedYear || selectedYear === 'all') return true;
  return extractRecordYear(rawDate) === selectedYear;
}

export function matchesPaymentYear(
  payment: Partial<PaymentReceipt> | null | undefined,
  selectedYear: string = 'all'
): boolean {
  if (!selectedYear || selectedYear === 'all') return true;
  if (!payment) return false;
  const dateYear = extractRecordYear(payment.paymentDate);
  if (dateYear) return dateYear === selectedYear;
  const coveredYear = extractRecordYear(getPaymentCoveredMonthKey(payment));
  return coveredYear === selectedYear;
}

export function matchesExpenseYear(
  expense: Partial<Expense> | null | undefined,
  selectedYear: string = 'all'
): boolean {
  if (!selectedYear || selectedYear === 'all') return true;
  if (!expense) return false;
  return extractRecordYear(expense.expenseDate) === selectedYear;
}

export function matchesSalaryYear(
  salary: Partial<SalaryPayment> | null | undefined,
  selectedYear: string = 'all'
): boolean {
  if (!selectedYear || selectedYear === 'all') return true;
  if (!salary) return false;
  const payYear = extractRecordYear(salary.paymentDate);
  if (payYear) return payYear === selectedYear;
  return extractRecordYear(salary.month) === selectedYear;
}

export function matchesCashLoanYear(
  loan: Partial<CashLoan> | null | undefined,
  selectedYear: string = 'all'
): boolean {
  if (!selectedYear || selectedYear === 'all') return true;
  if (!loan) return false;
  if (extractRecordYear(loan.loanDate) === selectedYear) return true;
  if (Array.isArray(loan.repayments)) {
    return loan.repayments.some((r) => extractRecordYear(r?.repaymentDate) === selectedYear);
  }
  return false;
}

export function matchesStudentYear(
  student: Partial<Student> | null | undefined,
  selectedYear: string = 'all'
): boolean {
  if (!selectedYear || selectedYear === 'all') return true;
  if (!student) return false;

  const enrollYear = extractRecordYear(student.enrollmentDate);
  if (enrollYear === selectedYear) return true;

  const startYear = extractRecordYear(student.serviceStartDate);
  if (startYear === selectedYear) return true;

  if (student.promotion && student.promotion.includes(selectedYear)) {
    return true;
  }

  return false;
}

export function matchesExamYear(
  exam: Partial<ExamApplication> | null | undefined,
  selectedYear: string = 'all'
): boolean {
  if (!selectedYear || selectedYear === 'all') return true;
  if (!exam) return false;
  return extractRecordYear(exam.submissionDate) === selectedYear;
}

export function matchesFollowUpYear(
  followUp: Partial<PedagogicalFollowUp> | null | undefined,
  selectedYear: string = 'all'
): boolean {
  if (!selectedYear || selectedYear === 'all') return true;
  if (!followUp) return false;
  return (
    extractRecordYear(followUp.dateISO) === selectedYear ||
    extractRecordYear(followUp.dateFr) === selectedYear
  );
}

export function matchesSupervisionYear(
  sup: Partial<SessionSupervision> | null | undefined,
  selectedYear: string = 'all'
): boolean {
  if (!selectedYear || selectedYear === 'all') return true;
  if (!sup) return false;
  return (
    extractRecordYear(sup.dateISO) === selectedYear ||
    extractRecordYear(sup.dateFr) === selectedYear
  );
}

export function matchesFormationYear(
  formation: Partial<Formation> | null | undefined,
  selectedYear: string = 'all'
): boolean {
  if (!selectedYear || selectedYear === 'all') return true;
  if (!formation) return false;
  return (
    extractRecordYear(formation.startDate) === selectedYear ||
    extractRecordYear(formation.endDate) === selectedYear ||
    extractRecordYear(formation.createdAt) === selectedYear
  );
}

export function getAvailableArchiveYears(sources: {
  students?: Student[];
  payments?: PaymentReceipt[];
  expenses?: Expense[];
  salaryPayments?: SalaryPayment[];
  cashLoans?: CashLoan[];
  exams?: ExamApplication[];
  pedagogicalFollowUps?: PedagogicalFollowUp[];
  sessionSupervisions?: SessionSupervision[];
  formations?: Formation[];
  supplySales?: SupplySale[];
}): string[] {
  const currentYear = new Date().getFullYear();
  const minBaselineYear = Math.min(2024, currentYear - 2);
  const yearSet = new Set<string>();

  for (let y = minBaselineYear; y <= currentYear; y++) {
    yearSet.add(String(y));
  }

  const addYear = (raw?: string | null) => {
    const y = extractRecordYear(raw);
    if (y && Number(y) >= 2020 && Number(y) <= currentYear + 5) {
      yearSet.add(y);
    }
  };

  (sources.students || []).forEach((s) => {
    addYear(s?.enrollmentDate);
    addYear(s?.serviceStartDate);
    if (s?.promotion) {
      const matches = s.promotion.match(/20\d{2}/g);
      if (matches) matches.forEach((m) => yearSet.add(m));
    }
  });

  (sources.payments || []).forEach((p) => {
    addYear(p?.paymentDate);
    addYear(p?.coveredMonth);
  });

  (sources.expenses || []).forEach((e) => addYear(e?.expenseDate));
  (sources.salaryPayments || []).forEach((s) => {
    addYear(s?.paymentDate);
    addYear(s?.month);
  });
  (sources.cashLoans || []).forEach((l) => {
    addYear(l?.loanDate);
    (l?.repayments || []).forEach((r) => addYear(r?.repaymentDate));
  });
  (sources.exams || []).forEach((ex) => addYear(ex?.submissionDate));
  (sources.pedagogicalFollowUps || []).forEach((f) => addYear(f?.dateISO || f?.dateFr));
  (sources.sessionSupervisions || []).forEach((s) => addYear(s?.dateISO || s?.dateFr));
  (sources.formations || []).forEach((f) => {
    addYear(f?.startDate);
    addYear(f?.endDate);
  });
  (sources.supplySales || []).forEach((sa) => addYear(sa?.saleDate));

  return Array.from(yearSet).sort((a, b) => b.localeCompare(a));
}
