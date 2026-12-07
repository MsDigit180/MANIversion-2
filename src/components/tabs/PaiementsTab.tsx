import React, { useState, useMemo, useEffect } from 'react';
import {
  CreditCard,
  Plus,
  Search,
  Filter,
  Printer,
  CheckCircle2,
  Clock,
  Download,
  DollarSign,
  TrendingUp,
  BadgeCheck,
  Calendar,
  FileText,
  Users,
  MessageCircle,
  Copy,
  AlertTriangle,
  ArrowRight,
  Send,
  FileSpreadsheet,
  Check,
  ChevronRight,
  ShieldCheck,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  History,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PaymentReceipt, MonthlyInvoice, Student } from '../../types';
import {
  formatReceiptPaymentDate,
  formatYYYYMMToFrench,
  FRENCH_MONTH_LIST,
  parseFlexibleDate,
} from '../../utils/dateUtils';
import {
  generateMonthlyInvoices,
  generateWhatsAppInvoiceMessage,
  generateSMSInvoiceMessage,
  getWhatsAppDirectLink,
  exportInvoicesToCSV,
} from '../../utils/invoiceUtils';
import { InvoiceModal } from '../modals/InvoiceModal';
import { PrintBatchInvoicesModal } from '../modals/PrintBatchInvoicesModal';
import { ConfirmDeleteModal } from '../modals/ConfirmDeleteModal';
import { RecordHistoryModal, HistoryModalTarget } from '../modals/RecordHistoryModal';
import {
  PrintPaymentListModal,
  exportPaymentsToCSV,
  getPaymentListDocumentTitle,
  downloadPaymentListPDF,
} from '../modals/PrintPaymentListModal';
import {
  isInscriptionCategory,
  isEncadrementCategory,
  getPaymentYearMonth,
  getPaymentCoveredMonthKey,
  getPaymentCoveredMonthSortKey,
  formatPaymentCoveredMonthLabel,
} from '../../utils/financialUtils';
import { matchesPaymentYear, matchesStudentYear } from '../../utils/yearArchiveUtils';
import { MonthlyCollectionsChart } from '../payments/MonthlyCollectionsChart';

type PaymentSortKey =
  | 'paymentDate_desc'
  | 'paymentDate_asc'
  | 'coveredMonth_desc'
  | 'coveredMonth_asc'
  | 'amount_desc'
  | 'amount_asc'
  | 'student_asc'
  | 'student_desc';

export const PaiementsTab: React.FC = () => {
  const {
    payments,
    students,
    setIsNewPaymentModalOpen,
    setSelectedReceipt,
    setFamilyPaymentTargetParent,
    deletePayment,
    showToast,
    campus,
    selectedYear,
  } = useApp();

  const [paymentToDelete, setPaymentToDelete] = useState<PaymentReceipt | null>(null);
  const [isDeletingPayment, setIsDeletingPayment] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<HistoryModalTarget | null>(null);

  // Mode switcher: Receipts log vs. Monthly Invoices
  const [activeSubTab, setActiveSubTab] = useState<'receipts' | 'invoices'>('receipts');

  // Receipts view state
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [coveredYear, setCoveredYear] = useState<string>(() => String(new Date().getFullYear()));
  const [coveredMonthFilter, setCoveredMonthFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<PaymentSortKey>('paymentDate_desc');
  const [search, setSearch] = useState<string>('');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);

  // Invoices view state
  const [invoiceMonth, setInvoiceMonth] = useState<string>(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  });
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<string>('all');
  const [invoiceSearch, setInvoiceSearch] = useState<string>('');
  const [groupByFamily, setGroupByFamily] = useState<boolean>(true);

  // Selected invoice for detail/print modal
  const [selectedInvoiceForModal, setSelectedInvoiceForModal] = useState<MonthlyInvoice | null>(null);
  const [isBatchPrintModalOpen, setIsBatchPrintModalOpen] = useState<boolean>(false);
  const [copiedInvoiceId, setCopiedInvoiceId] = useState<string | null>(null);

  const safePayments = useMemo(
    () =>
      selectedYear === 'all'
        ? payments || []
        : (payments || []).filter((p) => matchesPaymentYear(p, selectedYear)),
    [payments, selectedYear]
  );
  const safeStudents = useMemo(
    () =>
      selectedYear === 'all'
        ? students || []
        : (students || []).filter((s) => matchesStudentYear(s, selectedYear)),
    [students, selectedYear]
  );

  useEffect(() => {
    if (selectedYear === 'all') return;
    setCoveredYear(selectedYear);
    setCoveredMonthFilter((prev) => {
      if (/^\d{4}-\d{2}$/.test(prev)) {
        return `${selectedYear}-${prev.slice(5, 7)}`;
      }
      if (prev.startsWith('__year__')) {
        return `__year__${selectedYear}`;
      }
      return prev;
    });
    setInvoiceMonth((prev) => {
      const mm = prev.slice(5, 7) || '12';
      return `${selectedYear}-${mm}`;
    });
  }, [selectedYear]);

  // Statistiques par mois réglé et années disponibles pour le filtre complet des 12 mois de l'année
  const coveredMonthStats = useMemo(() => {
    const currentYearNum = new Date().getFullYear();
    const yearSet = new Set<string>([
      String(currentYearNum - 1),
      String(currentYearNum),
      String(currentYearNum + 1),
    ]);
    const byYearMonth = new Map<string, number>();
    const byMonthOnly = new Map<string, number>();
    const byYearOnly = new Map<string, number>();
    let noneCount = 0;

    safePayments.forEach((pay) => {
      const k = getPaymentCoveredMonthKey(pay);
      if (!k) {
        noneCount += 1;
        return;
      }
      const [yr, mm] = k.split('-');
      if (yr) {
        yearSet.add(yr);
        byYearOnly.set(yr, (byYearOnly.get(yr) || 0) + 1);
      }
      if (mm) {
        byMonthOnly.set(mm, (byMonthOnly.get(mm) || 0) + 1);
      }
      byYearMonth.set(k, (byYearMonth.get(k) || 0) + 1);
    });

    const years = Array.from(yearSet).sort((a, b) => b.localeCompare(a));
    return { years, byYearMonth, byMonthOnly, byYearOnly, noneCount };
  }, [safePayments]);

  const handleCoveredYearChange = (nextYear: string) => {
    setCoveredYear(nextYear);
    if (nextYear === 'all') {
      if (/^\d{4}-\d{2}$/.test(coveredMonthFilter)) {
        setCoveredMonthFilter(`__month__${coveredMonthFilter.slice(5, 7)}`);
      } else if (coveredMonthFilter.startsWith('__year__')) {
        setCoveredMonthFilter('all');
      }
    } else {
      if (/^\d{4}-\d{2}$/.test(coveredMonthFilter)) {
        setCoveredMonthFilter(`${nextYear}-${coveredMonthFilter.slice(5, 7)}`);
      } else if (coveredMonthFilter.startsWith('__month__')) {
        const mm = coveredMonthFilter.slice('__month__'.length);
        setCoveredMonthFilter(`${nextYear}-${mm}`);
      } else if (coveredMonthFilter.startsWith('__year__')) {
        setCoveredMonthFilter(`__year__${nextYear}`);
      }
    }
  };

  const handleToggleCoveredMonthBadge = (coveredKey: string) => {
    if (coveredMonthFilter === coveredKey) {
      setCoveredMonthFilter('all');
      return;
    }
    if (/^\d{4}-\d{2}$/.test(coveredKey)) {
      setCoveredYear(coveredKey.slice(0, 4));
    }
    setCoveredMonthFilter(coveredKey);
  };

  // Filtered & Sorted Payments (Journal de Caisse)
  const filteredPayments = useMemo(() => {
    const matches = safePayments.filter((pay) => {
      const searchLower = (search || '').toLowerCase();
      const receiptSafe = (pay.receiptNumber || '').toLowerCase();
      const studentSafe = (pay.studentName || '').toLowerCase();
      const methodSafe = pay.paymentMethod || '';
      const dateSafe = pay.paymentDate || '';
      const coveredKey = getPaymentCoveredMonthKey(pay);
      const coveredLabel = formatPaymentCoveredMonthLabel(pay).toLowerCase();

      const matchesSearch =
        receiptSafe.includes(searchLower) ||
        studentSafe.includes(searchLower) ||
        coveredLabel.includes(searchLower);
      const matchesCategory = categoryFilter === 'all' || pay.category === categoryFilter;
      const matchesMethod = methodFilter === 'all' || methodSafe.includes(methodFilter);
      const matchesCoveredMonth = (() => {
        if (coveredMonthFilter === 'all') return true;
        if (coveredMonthFilter === '__none__') return !coveredKey;
        if (coveredMonthFilter.startsWith('__month__')) {
          const mm = coveredMonthFilter.slice('__month__'.length);
          return Boolean(coveredKey && coveredKey.endsWith(`-${mm}`));
        }
        if (coveredMonthFilter.startsWith('__year__')) {
          const yyyy = coveredMonthFilter.slice('__year__'.length);
          return Boolean(coveredKey && coveredKey.startsWith(`${yyyy}-`));
        }
        return coveredKey === coveredMonthFilter;
      })();
      const matchesMonth =
        monthFilter === 'all' || (() => {
          const frenchMonth = formatYYYYMMToFrench(monthFilter);
          const [year, monthNum] = monthFilter.split('-');
          const parsedYearMonth = getPaymentYearMonth(pay);
          return (
            parsedYearMonth === monthFilter ||
            dateSafe.includes(monthFilter) ||
            dateSafe.includes(`${monthNum}/${year}`) ||
            (pay.notes && (
              pay.notes.toLowerCase().includes(frenchMonth.toLowerCase()) ||
              pay.notes.toLowerCase().includes(monthFilter.toLowerCase()) ||
              pay.notes.toLowerCase().includes(`${monthNum}/${year}`)
            ))
          );
        })();

      return matchesSearch && matchesCategory && matchesMethod && matchesCoveredMonth && matchesMonth;
    });

    const getDateMs = (p: PaymentReceipt): number => {
      const parsed = parseFlexibleDate(p.paymentDate);
      return parsed ? parsed.getTime() : 0;
    };

    return [...matches].sort((a, b) => {
      switch (sortBy) {
        case 'coveredMonth_desc': {
          const ka = getPaymentCoveredMonthSortKey(a);
          const kb = getPaymentCoveredMonthSortKey(b);
          const cmp = kb.localeCompare(ka);
          return cmp !== 0 ? cmp : getDateMs(b) - getDateMs(a);
        }
        case 'coveredMonth_asc': {
          const ka = getPaymentCoveredMonthSortKey(a) || '9999-99';
          const kb = getPaymentCoveredMonthSortKey(b) || '9999-99';
          const cmp = ka.localeCompare(kb);
          return cmp !== 0 ? cmp : getDateMs(a) - getDateMs(b);
        }
        case 'paymentDate_asc':
          return getDateMs(a) - getDateMs(b);
        case 'amount_desc':
          return (b.amount || 0) - (a.amount || 0);
        case 'amount_asc':
          return (a.amount || 0) - (b.amount || 0);
        case 'student_asc':
          return (a.studentName || '').localeCompare(b.studentName || '', 'fr', { sensitivity: 'base' });
        case 'student_desc':
          return (b.studentName || '').localeCompare(a.studentName || '', 'fr', { sensitivity: 'base' });
        case 'paymentDate_desc':
        default:
          return getDateMs(b) - getDateMs(a);
      }
    });
  }, [safePayments, search, categoryFilter, methodFilter, coveredMonthFilter, monthFilter, sortBy]);

  const toggleSortColumn = (field: 'paymentDate' | 'coveredMonth' | 'amount' | 'student') => {
    setSortBy((prev) => {
      if (field === 'coveredMonth') {
        return prev === 'coveredMonth_desc' ? 'coveredMonth_asc' : 'coveredMonth_desc';
      }
      if (field === 'paymentDate') {
        return prev === 'paymentDate_desc' ? 'paymentDate_asc' : 'paymentDate_desc';
      }
      if (field === 'amount') {
        return prev === 'amount_desc' ? 'amount_asc' : 'amount_desc';
      }
      return prev === 'student_asc' ? 'student_desc' : 'student_asc';
    });
  };

  const totalCollected = filteredPayments.reduce((acc, p) => acc + (p.amount || 0), 0);

  // RÈGLE MÉTIER : SÉPARATION STRICTE DES COMPTES D'INSCRIPTION ET D'ENCADREMENT
  const encadrementCollected = filteredPayments
    .filter((p) => isEncadrementCategory(p.category))
    .reduce((acc, p) => acc + (p.amount || 0), 0);

  const inscriptionCollected = filteredPayments
    .filter((p) => isInscriptionCategory(p.category))
    .reduce((acc, p) => acc + (p.amount || 0), 0);

  // Method breakdown
  const cashTotal = filteredPayments
    .filter((p) => p.paymentMethod === 'Espèces')
    .reduce((a, b) => a + (b.amount || 0), 0);
  const mobileTotal = filteredPayments
    .filter(
      (p) =>
        p.paymentMethod &&
        (p.paymentMethod.includes('Airtel') ||
          p.paymentMethod.includes('Flooz') ||
          p.paymentMethod.includes('Amana') ||
          p.paymentMethod.includes('Nita') ||
          p.paymentMethod.includes('Al Izza') ||
          p.paymentMethod.includes('Mobile') ||
          p.paymentMethod.includes('Wave'))
    )
    .reduce((a, b) => a + (b.amount || 0), 0);
  const bankTotal = filteredPayments
    .filter((p) => p.paymentMethod === 'Virement Bancaire')
    .reduce((a, b) => a + (b.amount || 0), 0);

  // Generated Monthly Invoices (élèves actifs uniquement, règlements du mois sélectionné)
  const allMonthlyInvoices = useMemo(() => {
    return generateMonthlyInvoices(safeStudents, invoiceMonth, {
      groupByFamily,
      dueDateDay: 10,
      payments: safePayments,
    });
  }, [safeStudents, safePayments, invoiceMonth, groupByFamily]);

  const filteredInvoices = useMemo(() => {
    return allMonthlyInvoices.filter((inv) => {
      if (!inv) return false;
      const searchLower = (invoiceSearch ?? '').trim().toLowerCase();
      const invNumSafe = (inv.invoiceNumber ?? '').toLowerCase();
      const guardianSafe = (inv.guardianName ?? '').toLowerCase();
      const phoneSafe = inv.guardianPhone ?? '';
      const studentItemsSafe = Array.isArray(inv.studentItems) ? inv.studentItems : [];

      const matchesSearch =
        !searchLower ||
        invNumSafe.includes(searchLower) ||
        guardianSafe.includes(searchLower) ||
        phoneSafe.includes(invoiceSearch) ||
        studentItemsSafe.some((s) => (s?.studentName ?? '').toLowerCase().includes(searchLower));

      const matchesStatus =
        invoiceStatusFilter === 'all' ||
        (invoiceStatusFilter === 'pending' && inv.status === 'En attente') ||
        (invoiceStatusFilter === 'partial' && inv.status === 'Partielle') ||
        (invoiceStatusFilter === 'paid' && inv.status === 'Payée') ||
        (invoiceStatusFilter === 'late' && inv.status === 'En retard');

      return matchesSearch && matchesStatus;
    });
  }, [allMonthlyInvoices, invoiceSearch, invoiceStatusFilter]);

  // Invoice Statistics for Current Selected Month
  const invoiceStats = useMemo(() => {
    const activeStudentsCount = safeStudents.filter((s) => s.tutoringStatus === 'Actif').length;
    const excludedStoppedCount = safeStudents.filter((s) => s.tutoringStatus !== 'Actif').length;
    const totalBilled = allMonthlyInvoices.reduce((sum, inv) => sum + inv.totalMonthlyFee, 0);
    const totalPaid = allMonthlyInvoices.reduce((sum, inv) => sum + inv.totalPaid, 0);
    const totalDue = allMonthlyInvoices.reduce((sum, inv) => sum + inv.netDue, 0);
    const paidCount = allMonthlyInvoices.filter((i) => i.status === 'Payée').length;
    const partialCount = allMonthlyInvoices.filter((i) => i.status === 'Partielle').length;
    const pendingCount = allMonthlyInvoices.filter((i) => i.status === 'En attente' || i.status === 'En retard').length;
    const collectionRate = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 100;

    return {
      totalBilled,
      totalPaid,
      totalDue,
      paidCount,
      partialCount,
      pendingCount,
      collectionRate,
      count: allMonthlyInvoices.length,
      activeStudentsCount,
      excludedStoppedCount,
    };
  }, [allMonthlyInvoices, safeStudents]);

  const handleCopySMS = (inv: MonthlyInvoice) => {
    const text = generateSMSInvoiceMessage(inv);
    navigator.clipboard.writeText(text);
    setCopiedInvoiceId(inv.id);
    showToast(`SMS copié pour ${inv.guardianName}`, 'success');
    setTimeout(() => setCopiedInvoiceId(null), 2500);
  };

  const handleSendWhatsApp = (inv: MonthlyInvoice) => {
    const message = generateWhatsAppInvoiceMessage(inv);
    const link = getWhatsAppDirectLink(inv.guardianPhone, message);
    window.open(link, '_blank');
    showToast(`WhatsApp ouvert pour ${inv.guardianName}`, 'info');
  };

  const handlePayForInvoice = (inv: MonthlyInvoice) => {
    if (inv.isFamilyInvoice) {
      setFamilyPaymentTargetParent({
        guardianName: inv.guardianName,
        guardianPhone: inv.guardianPhone,
        studentIds: (inv.studentItems || []).map((s) => s.studentId),
      });
    }
    setIsNewPaymentModalOpen(true);
  };

  const handleExportInvoicesCSV = () => {
    const label = formatYYYYMMToFrench(invoiceMonth);
    exportInvoicesToCSV(filteredInvoices, label);
    showToast(`Export CSV des factures de ${label} téléchargé avec succès.`, 'success');
  };

  const handleDirectExportPaymentsCSV = () => {
    const titleInfo = getPaymentListDocumentTitle({
      categoryFilter,
      methodFilter,
      monthFilter,
      coveredMonthFilter,
      searchQuery: search,
    });
    exportPaymentsToCSV(filteredPayments, titleInfo.title);
    showToast(`Export CSV généré avec succès pour ${filteredPayments.length} paiement(s).`, 'success');
  };

  const handleDirectExportPaymentsPDF = () => {
    const titleInfo = getPaymentListDocumentTitle({
      categoryFilter,
      methodFilter,
      monthFilter,
      coveredMonthFilter,
      searchQuery: search,
    });
    downloadPaymentListPDF(filteredPayments, titleInfo.title, titleInfo.subtitle, campus);
    showToast(`Journal PDF officiel téléchargé avec succès pour ${filteredPayments.length} règlement(s).`, 'success');
  };

  return (
    <div className="space-y-6">
      {/* Primary Sub-Tab Switcher: Receipts vs Monthly Invoices */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs border border-slate-200 dark:border-slate-700 shadow-sm">
          <button
            onClick={() => setActiveSubTab('receipts')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 font-bold transition-all cursor-pointer ${
              activeSubTab === 'receipts'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CreditCard className="h-4 w-4" />
            <span>Journal de Caisse & Reçus ({payments.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('invoices')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 font-bold transition-all cursor-pointer ${
              activeSubTab === 'invoices'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="h-4 w-4" />
            <div className="flex items-center gap-1.5">
              <span>Factures Mensuelles aux Parents</span>
              <span className="rounded bg-indigo-500/30 dark:bg-indigo-400/20 px-1.5 py-0.2 text-[10px] font-mono text-white">
                {allMonthlyInvoices.length}
              </span>
            </div>
          </button>
        </div>

        {/* Global Action Button */}
        <div className="flex flex-wrap items-center gap-2">
          {activeSubTab === 'invoices' ? (
            <>
              <button
                onClick={handleExportInvoicesCSV}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm transition-colors cursor-pointer"
                title="Exporter les factures du mois sélectionné en CSV"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>

              <button
                onClick={() => setIsBatchPrintModalOpen(true)}
                className="flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
                title="Imprimer toutes les factures du mois en continu (Avis d'échéance physique)"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimer Tout le Mois ({filteredInvoices.length})</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={handleDirectExportPaymentsCSV}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm transition-colors cursor-pointer"
                title="Télécharger la liste des paiements au format CSV"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>

              <button
                onClick={() => setIsPrintModalOpen(true)}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm transition-colors cursor-pointer"
                title="Imprimer ou télécharger la liste des paiements en PDF"
              >
                <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Imprimer / PDF ({filteredPayments.length})</span>
              </button>

              <button
                onClick={() => setIsNewPaymentModalOpen(true)}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Encaisser un Règlement</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SUB-VIEW 1: JOURNAL DE CAISSE & REÇUS */}
      {/* ========================================================================= */}
      {activeSubTab === 'receipts' && (
        <>
          {/* Top Financial Breakdown Cards */}
          {/* Top Financial Breakdown Cards - FLUX FINANCIERS CLOISONNÉS */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Compte 1 : Frais d'Encadrement */}
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wide">
                  Compte Frais d'Encadrement
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                  Scolarité
                </span>
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-emerald-950 dark:text-white tabular-nums">
                {(encadrementCollected ?? 0).toLocaleString()} <span className="text-xs font-normal text-slate-500">FCFA</span>
              </div>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium block mt-1">
                Suivi pédagogique & cours continus
              </span>
            </div>

            {/* Compte 2 : Frais d'Inscription */}
            <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wide">
                  Compte Frais d'Inscription
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                  Admission
                </span>
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-amber-950 dark:text-white tabular-nums">
                {(inscriptionCollected ?? 0).toLocaleString()} <span className="text-xs font-normal text-slate-500">FCFA</span>
              </div>
              <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium block mt-1">
                Frais d'admission uniques (cloisonnés)
              </span>
            </div>

            {/* Canal 1 : Espèces au Guichet */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Encaissements Espèces</span>
                <span className="text-[10px] text-slate-400 font-mono">Guichet</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {(cashTotal ?? 0).toLocaleString()} <span className="text-xs font-normal text-slate-500">FCFA</span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">
                Caisse physique Niamey 2000
              </span>
            </div>

            {/* Canal 2 : Mobile Money & Virements */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Digital & Banques</span>
                <span className="text-[10px] text-indigo-500 font-mono">Airtel/Moov/BOA</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                {(mobileTotal + bankTotal).toLocaleString()} <span className="text-xs font-normal text-slate-500">FCFA</span>
              </div>
              <span className="text-[11px] text-indigo-600 dark:text-indigo-300 block mt-1">
                Airtel, Flooz, Amana & Virement
              </span>
            </div>
          </div>

          {/* 6-Month / 12-Month Monthly Collections Line Chart */}
          <MonthlyCollectionsChart
            payments={safePayments}
            selectedMonthFilter={monthFilter}
            onSelectMonthFilter={setMonthFilter}
            onAddPayment={() => setIsNewPaymentModalOpen(true)}
            selectedYear={selectedYear}
          />

          {/* Action and Filter Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Rechercher par n° de reçu ou élève..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-200 placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="all">Toutes Catégories</option>
                <option value="Scolarité Mensuelle">Scolarité Mensuelle</option>
                <option value="Inscription">Inscription</option>
                <option value="Frais Concours">Frais Concours</option>
                <option value="Fournitures">Fournitures</option>
              </select>

              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="all">Tous Modes de Paiement</option>
                <option value="Espèces">Espèces</option>
                <option value="Airtel">Airtel Money</option>
                <option value="Flooz">Moov Flooz</option>
                <option value="Amana">Amana Transfert</option>
                <option value="Nita">Nita Transfert d'argent</option>
              </select>

              <div className="flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/60 dark:bg-emerald-950/30 px-3 py-1.5">
                <Calendar className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                  Mois réglé :
                </span>
                <select
                  value={coveredMonthFilter}
                  onChange={(e) => setCoveredMonthFilter(e.target.value)}
                  className="bg-transparent text-xs font-bold text-emerald-800 dark:text-emerald-200 focus:outline-none cursor-pointer"
                  title="Filtrer selon le mois réglé par l'élève (tous les mois de l'année)"
                >
                  <option value="all" className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                    Tous les mois
                  </option>
                  {coveredYear === 'all' ? (
                    FRENCH_MONTH_LIST.map((m) => {
                      const count = coveredMonthStats.byMonthOnly.get(m.num) || 0;
                      return (
                        <option
                          key={m.num}
                          value={`__month__${m.num}`}
                          className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                        >
                          {m.label} (toutes années){count > 0 ? ` (${count})` : ''}
                        </option>
                      );
                    })
                  ) : (
                    <>
                      {FRENCH_MONTH_LIST.map((m) => {
                        const key = `${coveredYear}-${m.num}`;
                        const count = coveredMonthStats.byYearMonth.get(key) || 0;
                        return (
                          <option
                            key={key}
                            value={key}
                            className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                          >
                            {m.label} {coveredYear}
                            {count > 0 ? ` (${count})` : ''}
                          </option>
                        );
                      })}
                      <option
                        value={`__year__${coveredYear}`}
                        className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold"
                      >
                        Toute l'année {coveredYear}
                        {(coveredMonthStats.byYearOnly.get(coveredYear) || 0) > 0
                          ? ` (${coveredMonthStats.byYearOnly.get(coveredYear)})`
                          : ''}
                      </option>
                    </>
                  )}
                  <option
                    value="__none__"
                    className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                  >
                    Frais ponctuels / Admission
                    {coveredMonthStats.noneCount > 0 ? ` (${coveredMonthStats.noneCount})` : ''}
                  </option>
                </select>

                <select
                  value={coveredYear}
                  onChange={(e) => handleCoveredYearChange(e.target.value)}
                  className="rounded-lg border border-emerald-300/80 dark:border-emerald-700/80 bg-white/80 dark:bg-slate-800 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 focus:outline-none cursor-pointer"
                  title="Choisir l'année pour le filtre des mois réglés"
                >
                  {coveredMonthStats.years.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                  <option value="all">Toutes</option>
                </select>

                {coveredMonthFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setCoveredMonthFilter('all')}
                    className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80 hover:text-emerald-950 dark:hover:text-white ml-0.5 underline cursor-pointer"
                  >
                    Tous
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-3 py-1.5">
                <ArrowUpDown className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Trier :</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as PaymentSortKey)}
                  className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
                  title="Trier les paiements"
                >
                  <option value="paymentDate_desc">Date d'encaissement (Récent → Ancien)</option>
                  <option value="paymentDate_asc">Date d'encaissement (Ancien → Récent)</option>
                  <option value="coveredMonth_desc">Mois réglé (Récent → Ancien)</option>
                  <option value="coveredMonth_asc">Mois réglé (Ancien → Récent)</option>
                  <option value="amount_desc">Montant (Décroissant)</option>
                  <option value="amount_asc">Montant (Croissant)</option>
                  <option value="student_asc">Élève (A → Z)</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-3 py-1.5">
                <Calendar className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Encaissé en :</span>
                <input
                  type="month"
                  value={monthFilter === 'all' ? '' : monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value ? e.target.value : 'all')}
                  className="bg-transparent text-xs text-indigo-700 dark:text-indigo-300 font-bold focus:outline-none cursor-pointer"
                  title="Filtrer par mois d'encaissement"
                />
                {monthFilter !== 'all' && (
                  <button
                    onClick={() => setMonthFilter('all')}
                    className="text-[10px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 ml-1 underline cursor-pointer"
                  >
                    Tous
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleDirectExportPaymentsCSV}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-750 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm transition-colors cursor-pointer"
                title="Exporter les paiements filtrés en CSV"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>

              <button
                onClick={() => setIsPrintModalOpen(true)}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-750 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm transition-colors cursor-pointer"
                title="Imprimer ou enregistrer la liste des paiements en PDF"
              >
                <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Imprimer / PDF</span>
              </button>

              <button
                onClick={() => setIsNewPaymentModalOpen(true)}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Encaisser un Règlement</span>
              </button>
            </div>
          </div>

          {/* Receipts Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-100 dark:bg-slate-750 text-slate-700 dark:text-slate-200 uppercase tracking-wider text-[10px] font-semibold border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSortColumn('paymentDate')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-white cursor-pointer uppercase"
                      >
                        <span>N° Reçu & Date</span>
                        {sortBy === 'paymentDate_asc' ? (
                          <ArrowUp className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        ) : sortBy === 'paymentDate_desc' ? (
                          <ArrowDown className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-45" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSortColumn('student')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-white cursor-pointer uppercase"
                      >
                        <span>Élève / Payeur</span>
                        {sortBy === 'student_asc' ? (
                          <ArrowUp className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        ) : sortBy === 'student_desc' ? (
                          <ArrowDown className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-45" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-4">Prestation</th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSortColumn('coveredMonth')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-white cursor-pointer uppercase"
                        title="Trier par mois réglé"
                      >
                        <span>Mois Réglé</span>
                        {sortBy === 'coveredMonth_asc' ? (
                          <ArrowUp className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        ) : sortBy === 'coveredMonth_desc' ? (
                          <ArrowDown className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-45" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-4">Mode de Règlement</th>
                    <th className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSortColumn('amount')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-950 dark:hover:text-white cursor-pointer uppercase ml-auto"
                      >
                        <span>Montant (FCFA)</span>
                        {sortBy === 'amount_asc' ? (
                          <ArrowUp className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        ) : sortBy === 'amount_desc' ? (
                          <ArrowDown className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-45" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-4">Agent Encaissseur</th>
                    <th className="py-3 px-4 text-center">Sync</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {safePayments.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-16 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center max-w-md mx-auto space-y-3">
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            <CreditCard className="h-6 w-6" />
                          </div>
                          <div className="space-y-1">
                            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Aucun encaissement dans la base de données</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Le journal de caisse est actuellement vide. Cliquez sur le bouton ci-dessous pour émettre votre premier reçu.
                            </p>
                          </div>
                          <button
                            onClick={() => setIsNewPaymentModalOpen(true)}
                            className="mt-2 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 transition-colors cursor-pointer"
                          >
                            <Plus className="h-4 w-4" />
                            <span>Nouveau Paiement / Reçu</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        <CreditCard className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p className="font-medium text-slate-700 dark:text-slate-300">Aucun encaissement ne correspond à ces critères.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((pay) => {
                      const coveredKey = getPaymentCoveredMonthKey(pay);
                      const coveredLabel = formatPaymentCoveredMonthLabel(pay);
                      return (
                      <tr key={pay.id} className="hover:bg-slate-50 dark:hover:bg-slate-750/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold text-slate-900 dark:text-white">
                            {pay.receiptNumber}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            {formatReceiptPaymentDate(pay.paymentDate)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {pay.studentName}
                          </div>
                          {(pay.isMultiStudent || (pay.studentBreakdown && pay.studentBreakdown.length > 1)) && (
                            <div className="mt-1 flex items-center gap-1">
                              <span className="inline-flex items-center gap-1 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                Reçu Groupé Famille ({pay.studentBreakdown?.length || 2} él.)
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          {isInscriptionCategory(pay.category) ? (
                            <span className="inline-block rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80 px-2 py-0.5 text-[10.5px] font-bold">
                              Compte Inscription
                            </span>
                          ) : isEncadrementCategory(pay.category) ? (
                            <span className="inline-block rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 px-2 py-0.5 text-[10.5px] font-bold">
                              Compte Encadrement
                            </span>
                          ) : (
                            <span className="inline-block rounded-md bg-slate-100 dark:bg-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                              {pay.category}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {coveredKey ? (
                            <button
                              type="button"
                              onClick={() => handleToggleCoveredMonthBadge(coveredKey)}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                                coveredMonthFilter === coveredKey
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/80 hover:bg-indigo-100 dark:hover:bg-indigo-900/50'
                              }`}
                              title="Cliquer pour filtrer par ce mois réglé"
                            >
                              <Calendar className="h-3 w-3 shrink-0" />
                              <span>{coveredLabel}</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-700/70 px-2.5 py-1 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                              {coveredLabel}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {pay.paymentMethod}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                          <div>+{(pay?.amount ?? 0).toLocaleString()}</div>
                          {(pay?.discountAmount ?? 0) > 0 && (
                            <div
                              className="mt-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400"
                              title={pay.discountReason || 'Remise accordée aux parents'}
                            >
                              Remise : -{(pay.discountAmount ?? 0).toLocaleString()} F
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <img
                              src={pay.agentAvatar || 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80'}
                              alt={pay.agentName}
                              className="h-6 w-6 rounded-lg object-cover ring-1 ring-emerald-500/30"
                            />
                            <div>
                              <div className="font-bold text-[11px] text-slate-900 dark:text-white">
                                {pay.agentName}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {pay.agentRole}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {pay.syncStatus === 'synced' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-500/20">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>OK</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-500/30">
                              <Clock className="h-3 w-3" />
                              <span>Cache</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setHistoryTarget({ type: 'payment', record: pay })}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 hover:border-indigo-200 dark:hover:border-indigo-500/30 transition-colors cursor-pointer"
                              title="Voir l'historique des modifications"
                              aria-label={`Historique du reçu ${pay.receiptNumber}`}
                            >
                              <History className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setSelectedReceipt(pay)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors cursor-pointer"
                              title="Aperçu / Imprimer le reçu officiel"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setPaymentToDelete(pay)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer"
                              title="Supprimer définitivement ce paiement"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* SUB-VIEW 2: FACTURES MENSUELLES AUX PARENTS D'ÉLÈVES */}
      {/* ========================================================================= */}
      {activeSubTab === 'invoices' && (
        <div className="space-y-6">
          {/* Monthly Invoicing KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Card 1: Total Facturé */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Total Facturé · {formatYYYYMMToFrench(invoiceMonth)}
                </span>
                <FileText className="h-4 w-4 text-indigo-500" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {(invoiceStats?.totalBilled ?? 0).toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500">FCFA</span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                {invoiceStats?.count ?? 0} factures ({invoiceStats?.activeStudentsCount ?? 0} actifs
                {(invoiceStats?.excludedStoppedCount ?? 0) > 0
                  ? ` · ${invoiceStats.excludedStoppedCount} arrêt(s) exclus`
                  : ''}
                )
              </span>
            </div>

            {/* Card 2: Recouvré */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Recouvré · {formatYYYYMMToFrench(invoiceMonth)}
                </span>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {(invoiceStats?.totalPaid ?? 0).toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500">FCFA</span>
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                <span>Taux de recouvrement : {invoiceStats?.collectionRate ?? 0}%</span>
              </div>
            </div>

            {/* Card 3: Reste à Recouvrer / Dû */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                  Solde à Recouvrer (Impayés)
                </span>
                <AlertTriangle className="h-4 w-4 text-rose-500" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                {(invoiceStats?.totalDue ?? 0).toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500">FCFA</span>
              </div>
              <span className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                {(invoiceStats?.pendingCount ?? 0) + (invoiceStats?.partialCount ?? 0)} factures en attente / partielles
              </span>
            </div>

            {/* Card 4: Actions Globales & Envoi */}
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/70 to-indigo-100/30 dark:from-indigo-950/40 dark:to-slate-800 p-4 shadow-sm flex flex-col justify-between">
              <div>
                <span className="text-xs font-bold text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
                  <Send className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Distribution & Envoi</span>
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                  Imprimez les avis d'échéance ou transmettez-les par WhatsApp direct aux parents.
                </p>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={() => setIsBatchPrintModalOpen(true)}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 py-1.5 px-2 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimer Lot</span>
                </button>
              </div>
            </div>
          </div>

          {/* Month Controller & Filter Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              {/* Month Picker */}
              <div className="flex items-center gap-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/40 px-3 py-1.5">
                <Calendar className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                  Mois de facturation :
                </span>
                <input
                  type="month"
                  value={invoiceMonth}
                  onChange={(e) => {
                    if (e.target.value) setInvoiceMonth(e.target.value);
                  }}
                  className="bg-transparent text-xs font-bold text-indigo-700 dark:text-indigo-300 focus:outline-none cursor-pointer"
                />
              </div>

              {/* Search parent or student */}
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Rechercher parent, téléphone ou élève..."
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-200 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {/* Status Filter */}
              <select
                value={invoiceStatusFilter}
                onChange={(e) => setInvoiceStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="all">Tous les Statuts</option>
                <option value="pending">En attente (Non payé)</option>
                <option value="partial">Partiellement réglé</option>
                <option value="paid">Intégralement Payé</option>
                <option value="late">En retard d'échéance</option>
              </select>

              {/* Group By Family Toggle */}
              <button
                onClick={() => setGroupByFamily(!groupByFamily)}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  groupByFamily
                    ? 'border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-750 text-slate-700 dark:text-slate-300'
                }`}
                title="Regrouper les factures par famille / tuteur légal"
              >
                <Users className="h-3.5 w-3.5" />
                <span>{groupByFamily ? 'Groupé par Famille' : '1 Facture / Élève'}</span>
              </button>
            </div>
          </div>

          {/* Invoices List Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-100 dark:bg-slate-750 text-slate-700 dark:text-slate-200 uppercase tracking-wider text-[10px] font-semibold border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-3.5 px-4">Réf Facture & Échéance</th>
                    <th className="py-3.5 px-4">Tuteur Légal / Parent</th>
                    <th className="py-3.5 px-4">Enfants Bénéficiaires</th>
                    <th className="py-3.5 px-4 text-right">Total Facturé</th>
                    <th className="py-3.5 px-4 text-right">Déjà Versé</th>
                    <th className="py-3.5 px-4 text-right">Net à Payer</th>
                    <th className="py-3.5 px-4 text-center">Statut</th>
                    <th className="py-3.5 px-4 text-right">Actions Facture & Envoi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p className="font-medium text-slate-700 dark:text-slate-300">
                          Aucune facture ne correspond aux filtres actuels.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr
                        key={inv.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-750/50 transition-colors"
                      >
                        {/* 1. Ref & Dates */}
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                            <span>{inv.invoiceNumber}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Échéance : <strong className="text-slate-700 dark:text-slate-300">{inv.dueDate}</strong>
                          </div>
                        </td>

                        {/* 2. Guardian / Parent */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {inv.guardianName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                            📞 {inv.guardianPhone || 'Non renseigné'}
                          </div>
                        </td>

                        {/* 3. Children */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1">
                            {(inv.studentItems || []).map((st) => (
                              <div key={st.studentId} className="flex items-center gap-1.5">
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {st.studentName}
                                </span>
                                <span className="rounded bg-slate-100 dark:bg-slate-700 px-1.5 py-0.2 text-[10px] text-slate-600 dark:text-slate-300 font-semibold">
                                  {st.level}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  ({(st?.monthlyFee ?? 0).toLocaleString()} F)
                                </span>
                              </div>
                            ))}
                            {inv.isFamilyInvoice && (
                              <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 px-1.5 py-0.5 rounded w-fit border border-purple-200 dark:border-purple-800/50 mt-0.5">
                                <Users className="h-3 w-3" />
                                <span>Facture Groupée Fratrie ({inv.studentItems.length} enfants)</span>
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 4. Total Billed */}
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {(inv?.totalMonthlyFee ?? 0).toLocaleString()} F
                        </td>

                        {/* 5. Paid Amount */}
                        <td className="py-3.5 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                          {(inv?.totalPaid ?? 0) > 0 ? `+${(inv?.totalPaid ?? 0).toLocaleString()} F` : '0 F'}
                        </td>

                        {/* 6. Net Due */}
                        <td className="py-3.5 px-4 text-right font-mono font-bold">
                          {(inv?.netDue ?? 0) > 0 ? (
                            <span className="text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-900/50">
                              {(inv?.netDue ?? 0).toLocaleString()} FCFA
                            </span>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400">0 FCFA</span>
                          )}
                        </td>

                        {/* 7. Status */}
                        <td className="py-3.5 px-4 text-center">
                          {inv.status === 'Payée' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-500/20">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Soldée</span>
                            </span>
                          )}
                          {inv.status === 'Partielle' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-500/20">
                              <Clock className="h-3 w-3" />
                              <span>Partielle</span>
                            </span>
                          )}
                          {inv.status === 'En attente' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-600">
                              <Clock className="h-3 w-3" />
                              <span>À recouvrer</span>
                            </span>
                          )}
                          {inv.status === 'En retard' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 px-2 py-0.5 rounded-md border border-rose-200 dark:border-rose-500/20">
                              <AlertTriangle className="h-3 w-3" />
                              <span>En retard</span>
                            </span>
                          )}
                        </td>

                        {/* 8. Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* View / Print Invoice */}
                            <button
                              onClick={() => setSelectedInvoiceForModal(inv)}
                              className="flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer shadow-xs"
                              title="Voir et imprimer la facture individuelle officielle"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>Facture</span>
                            </button>

                            {/* WhatsApp Direct Send */}
                            <button
                              onClick={() => handleSendWhatsApp(inv)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                              title="Envoyer la facture via WhatsApp au parent"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </button>

                            {/* Copy SMS */}
                            <button
                              onClick={() => handleCopySMS(inv)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                              title="Copier le texte SMS de relance"
                            >
                              {copiedInvoiceId === inv.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>

                            {/* Encaisser button if balance remains */}
                            {inv.netDue > 0 && (
                              <button
                                onClick={() => handlePayForInvoice(inv)}
                                className="flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2 py-1 text-[11px] font-bold text-white shadow-xs transition-colors cursor-pointer ml-1"
                                title="Encaisser le règlement pour cette facture"
                              >
                                <CreditCard className="h-3 w-3" />
                                <span className="hidden lg:inline">Encaisser</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer summary */}
            <div className="border-t border-slate-200 dark:border-slate-700 px-4 py-3 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 dark:bg-slate-750">
              <div className="flex items-center gap-2">
                <span>
                  {filteredInvoices.length} factures affichées ({formatYYYYMMToFrench(invoiceMonth)})
                </span>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400 font-mono">
                  Reste total à recouvrer : {(invoiceStats?.totalDue ?? 0).toLocaleString()} FCFA
                </span>
              </div>
              <span>Cabinet Cab-Appuis · Niamey (Niger)</span>
            </div>
          </div>
        </div>
      )}

      {/* Individual Invoice Modal */}
      <InvoiceModal
        invoice={selectedInvoiceForModal}
        isOpen={!!selectedInvoiceForModal}
        onClose={() => setSelectedInvoiceForModal(null)}
        onPayInvoice={(inv) => handlePayForInvoice(inv)}
      />

      {/* Print Batch Monthly Invoices Modal */}
      <PrintBatchInvoicesModal
        invoices={filteredInvoices}
        monthLabel={formatYYYYMMToFrench(invoiceMonth)}
        isOpen={isBatchPrintModalOpen}
        onClose={() => setIsBatchPrintModalOpen(false)}
      />

      {/* Print & PDF Payments List Modal */}
      <PrintPaymentListModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        payments={filteredPayments}
        categoryFilter={categoryFilter}
        methodFilter={methodFilter}
        monthFilter={monthFilter}
        coveredMonthFilter={coveredMonthFilter}
        searchQuery={search}
      />

      {/* Confirmation de suppression du paiement */}
      <ConfirmDeleteModal
        isOpen={!!paymentToDelete}
        title="Supprimer ce paiement ?"
        message={
          paymentToDelete
            ? `Êtes-vous certain de vouloir supprimer définitivement le paiement N° ${paymentToDelete.receiptNumber || 'N/A'} d'un montant de ${(paymentToDelete?.amount ?? 0).toLocaleString()} FCFA pour "${paymentToDelete.studentName || 'Élève'}" ?\n\nCette action annulera l'enregistrement de caisse et déduira automatiquement ce montant des paiements effectués par l'élève / la famille, réajustant en temps réel son solde restant et son statut financier.`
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

      {/* Historique des modifications du reçu */}
      <RecordHistoryModal
        target={historyTarget}
        onClose={() => setHistoryTarget(null)}
      />
    </div>
  );
};
