/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { LoginView } from './components/auth/LoginView';
import { TopBar } from './components/layout/TopBar';
import { Sidebar } from './components/layout/Sidebar';
import { KPIHighlights } from './components/dashboard/KPIHighlights';
import { OperationsFeed } from './components/dashboard/OperationsFeed';
import { PriorityAlerts } from './components/dashboard/PriorityAlerts';
import { AdminMemoBoard } from './components/dashboard/AdminMemoBoard';
import { DailyDashboardPrintPortal } from './components/dashboard/DailyDashboardPrintPortal';
import { InscriptionsTab } from './components/tabs/InscriptionsTab';
import { SuiviPedagogiqueTab } from './components/tabs/SuiviPedagogiqueTab';
import { PaiementsTab } from './components/tabs/PaiementsTab';
import { DepensesCaisseTab } from './components/tabs/DepensesCaisseTab';
import { ConcoursTab } from './components/tabs/ConcoursTab';
import { FormationsTab } from './components/tabs/FormationsTab';
import { EncadreursTab } from './components/tabs/EncadreursTab';
import { EmploiDuTempsTab } from './components/tabs/EmploiDuTempsTab';
import { SessionSupervisionView } from './components/encadreurs/SessionSupervisionView';
import { BoutiqueTab } from './components/tabs/BoutiqueTab';
import { SettingsTab } from './components/tabs/SettingsTab';
import { NewEnrollmentModal } from './components/modals/NewEnrollmentModal';
import { PedagogicalFollowUpModal } from './components/modals/PedagogicalFollowUpModal';
import { FormationModal } from './components/modals/FormationModal';
import { NewPaymentModal } from './components/modals/NewPaymentModal';
import { NewExpenseModal } from './components/modals/NewExpenseModal';
import { CashLoanModal } from './components/modals/CashLoanModal';
import { NewSupplySaleModal } from './components/modals/NewSupplySaleModal';
import { NewProductModal } from './components/modals/NewProductModal';
import { RestockModal } from './components/modals/RestockModal';
import { NewExamDossierModal } from './components/modals/NewExamDossierModal';
import { ReceiptModal } from './components/modals/ReceiptModal';
import { StopTutoringModal } from './components/modals/StopTutoringModal';
import { AssignTutorModal } from './components/modals/AssignTutorModal';
import { SyncDrawerModal } from './components/modals/SyncDrawerModal';
import { PayTutorSalaryModal } from './components/modals/PayTutorSalaryModal';
import { GlobalSearchPalette } from './components/modals/GlobalSearchPalette';
import { Toast } from './components/common/Toast';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import {
  Users,
  CreditCard,
  GraduationCap,
  Package,
  Layers,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Building,
  Settings,
  Wallet,
  FileText,
  Printer,
  AlertTriangle,
  ClipboardCheck,
  Archive,
  X,
} from 'lucide-react';
import { TabKey } from './types';
import { downloadDailyDashboardReportPDF } from './utils/pdfExportUtils';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught an unhandled rendering error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-full flex-col items-center justify-center bg-slate-900 text-white p-6 text-center">
          <div className="max-w-md rounded-2xl bg-slate-800 p-6 border border-slate-700 shadow-2xl space-y-4">
            <div className="h-12 w-12 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
              <Settings className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-100">Interface Recouvrée avec Succès</h2>
            <p className="text-xs text-slate-400">
              Un composant a rencontré un état imprévu. Vos données Firebase restent protégées et intactes.
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Recharger l'Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const DashboardContent: React.FC = () => {
  const {
    currentTab,
    setCurrentTab,
    campus,
    timePeriod,
    selectedYear,
    setSelectedYear,
    isAuthenticated,
    isLoading,
    theme,
    isAssignModalOpen,
    setIsAssignModalOpen,
    selectedStudentForAssignment,
    setSelectedStudentForAssignment,
    selectedTutorForAssignment,
    setSelectedTutorForAssignment,
    isPaySalaryModalOpen,
    setIsPaySalaryModalOpen,
    selectedTutorForSalary,
    setSelectedTutorForSalary,
    students,
    payments,
    expenses,
    salaryPayments,
    cashLoans,
    sessionSupervisions,
    setSupervisionViewMode,
    currentUser,
    showToast,
  } = useApp();

  const pendingCatchUps = (sessionSupervisions || []).filter(
    (s) => s && s.supervisionStatus === 'À rattraper' && s.catchUpStatus !== 'Rattrapé'
  );
  const [embeddedTab, setEmbeddedTab] = useState<'inscriptions' | 'paiements' | 'depenses' | 'concours' | 'boutique'>('inscriptions');
  const [isGeneratingDailyPdf, setIsGeneratingDailyPdf] = useState(false);
  const [isPrintingDailyReport, setIsPrintingDailyReport] = useState(false);

  const handleDownloadDailyPdf = async () => {
    if (isGeneratingDailyPdf) return;
    setIsGeneratingDailyPdf(true);
    try {
      await downloadDailyDashboardReportPDF({
        students: students || [],
        payments: payments || [],
        expenses: expenses || [],
        salaryPayments: salaryPayments || [],
        cashLoans: cashLoans || [],
        campusName: campus,
        agentName: currentUser?.fullName,
      });
      showToast('Rapport récapitulatif journalier PDF téléchargé avec succès.', 'success');
    } catch (error) {
      console.error('Erreur génération rapport journalier PDF:', error);
      showToast('Erreur lors de la génération du rapport PDF.', 'warning');
    } finally {
      setIsGeneratingDailyPdf(false);
    }
  };

  const handlePrintDailyReport = () => {
    setIsPrintingDailyReport(true);
    document.body.classList.add('is-printing-invoice');

    const cleanup = () => {
      document.body.classList.remove('is-printing-invoice');
      setIsPrintingDailyReport(false);
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    setTimeout(() => {
      window.print();
    }, 80);
  };

  // If not authenticated, render Login view
  if (!isAuthenticated) {
    return (
      <div className={theme === 'dark' ? 'dark' : ''}>
        <LoginView />
        <Toast />
        <OfflineIndicator />
      </div>
    );
  }

  // Loading state during initial Firebase snapshot resolution
  if (isLoading) {
    return (
      <div className={`flex h-screen w-full flex-col items-center justify-center bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 transition-colors ${theme === 'dark' ? 'dark' : ''}`}>
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent shadow-md" />
          <p className="text-sm font-semibold">Chargement en cours...</p>
          <p className="text-xs text-slate-400">Connexion et synchronisation avec Google Firebase...</p>
        </div>
      </div>
    );
  }

  const getPeriodLabel = () => {
    const yearSuffix = selectedYear !== 'all' ? ` (${selectedYear})` : '';
    switch (timePeriod) {
      case 'today':
        return "Aujourd'hui";
      case 'week':
        return 'Cette Semaine';
      case 'month': {
        const now = new Date();
        const mName = now.toLocaleString('fr-FR', { month: 'long' });
        const capitalized = mName.charAt(0).toUpperCase() + mName.slice(1);
        const y = selectedYear !== 'all' ? selectedYear : now.getFullYear();
        return `Mois de ${capitalized} ${y}`;
      }
      case 'term':
        return `2ème Trimestre${yearSuffix}`;
      case 'year':
        return selectedYear !== 'all' ? `Archive Année ${selectedYear}` : 'Toutes les années';
      default:
        return selectedYear !== 'all' ? `Année ${selectedYear}` : 'Toutes les années';
    }
  };

  return (
    <div
      id="app-main-layout"
      className={`flex h-screen w-full overflow-hidden bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200 ${theme === 'dark' ? 'dark' : ''}`}
    >
      {/* Retractable Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
        {/* TopBar with 3-Zone Contract & Theme Switcher */}
        <TopBar />

        {/* Scrollable Viewport */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">
            {/* Contextual Header / Breadcrumbs */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Cab-Appuis</span>
                  <span aria-hidden="true">/</span>
                  <span className="text-slate-700 dark:text-slate-300 font-medium">{campus}</span>
                  <span aria-hidden="true">/</span>
                  <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                    {currentTab === 'dashboard' && 'Centre de Contrôle Administratif'}
                    {currentTab === 'inscriptions' && 'Inscriptions & Registre Scolaire'}
                    {currentTab === 'suivi' && 'Suivi Pédagogique Individuel'}
                    {currentTab === 'paiements' && 'Journal de Caisse & Règlements'}
                    {currentTab === 'depenses' && 'Dépenses, Salaires & État de Caisse'}
                    {currentTab === 'concours' && 'Pôle Concours Fonction Publique'}
                    {currentTab === 'formations' && 'Organisation de Formations Uniques'}
                    {currentTab === 'encadreurs' && 'Gestion Pédagogique des Encadreurs'}
                    {currentTab === 'emploi_du_temps' && 'Emploi du Temps Général Hebdomadaire'}
                    {currentTab === 'supervision' && 'Supervision & Contrôle des Séances'}
                    {currentTab === 'boutique' && 'Fournitures & Magasin Central'}
                    {currentTab === 'settings' && 'Paramètres, Sécurité & Profil'}
                  </span>
                </div>
                <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
                  {currentTab === 'dashboard' && 'Tableau de Bord Back-Office'}
                  {currentTab === 'inscriptions' && 'Gestion des Élèves & Registre Scolaire'}
                  {currentTab === 'suivi' && 'Suivi Pédagogique & Progression des Élèves'}
                  {currentTab === 'paiements' && 'Gestion de la Caisse, Reçus & Relances'}
                  {currentTab === 'depenses' && 'Dépenses & Solde Net en Caisse'}
                  {currentTab === 'concours' && 'Inscriptions & Dossiers Concours Directs'}
                  {currentTab === 'formations' && 'Catalogue & Organisation des Formations Uniques'}
                  {currentTab === 'encadreurs' && 'Annuaire des Encadreurs & Suivi des Séances'}
                  {currentTab === 'emploi_du_temps' && 'Emploi du Temps Général par Semaine'}
                  {currentTab === 'supervision' && 'Supervision des Séances de Cours (Fait / À rattraper)'}
                  {currentTab === 'boutique' && 'Vente & Inventaire des Fournitures'}
                  {currentTab === 'settings' && 'Paramètres Généraux & Gestion des Identifiants'}
                </h1>
              </div>

              {/* Status indicator tag & Daily PDF Report */}
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                {currentTab === 'dashboard' && (
                  <>
                    <button
                      type="button"
                      onClick={handleDownloadDailyPdf}
                      disabled={isGeneratingDailyPdf}
                      title="Télécharger le rapport récapitulatif PDF de la journée (inscriptions & paiements)"
                      className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>{isGeneratingDailyPdf ? 'Génération...' : 'Rapport Journalier PDF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handlePrintDailyReport}
                      title="Imprimer directement la vue récapitulative du jour via l'impression native du navigateur"
                      className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm transition-colors cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Imprimer le Rapport</span>
                    </button>
                  </>
                )}
                <span className={`rounded-xl border px-3 py-1 font-mono text-[11px] shadow-sm ${
                  selectedYear !== 'all'
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 font-bold'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}>
                  {getPeriodLabel()}
                </span>
                <span className="hidden md:inline text-slate-300 dark:text-slate-600">·</span>
                <span className="hidden md:inline text-emerald-600 dark:text-emerald-400 text-[11px] font-medium flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Mode Offline-First actif
                </span>
              </div>
            </div>

            {selectedYear !== 'all' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-2.5 text-xs shadow-xs">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                  <Archive className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    <strong>Mode Archives {selectedYear}</strong> — Les données financières (caisse, dépenses, factures) et pédagogiques (élèves, suivis, séances) sont filtrées sur l&apos;année <strong>{selectedYear}</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedYear('all')}
                  className="inline-flex items-center gap-1 self-start sm:self-auto rounded-lg border border-amber-400/70 dark:border-amber-600 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  <span>Toutes les années</span>
                </button>
              </div>
            )}

            {/* TAB: DASHBOARD VIEW */}
            {currentTab === 'dashboard' && (
              <>
                {/* 0. Alerte Visuelle Pédagogique (Séances à rattraper) */}
                {pendingCatchUps.length > 0 && (
                  <div
                    role="status"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/30 px-4 py-3 shadow-xs"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                        <AlertTriangle className="h-4.5 w-4.5" />
                        <span className="absolute -top-1 -right-1 flex h-3 w-3">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500" />
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            Suivi Pédagogique : {pendingCatchUps.length} séance{pendingCatchUps.length > 1 ? 's' : ''} marquée{pendingCatchUps.length > 1 ? 's' : ''} « À rattraper »
                          </span>
                          <span className="inline-flex items-center rounded-md bg-amber-200/80 dark:bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-900 dark:text-amber-300">
                            {pendingCatchUps.length} en attente
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                          {pendingCatchUps
                            .slice(0, 2)
                            .map(
                              (c) =>
                                `${c.subject} (${c.groupName || c.studentName} · ${c.tutorName} le ${c.dateFr})`
                            )
                            .join(' · ')}
                          {pendingCatchUps.length > 2
                            ? ` · +${pendingCatchUps.length - 2} autre${pendingCatchUps.length - 2 > 1 ? 's' : ''}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSupervisionViewMode('catchups');
                        setCurrentTab('supervision');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      <span>Voir les rattrapages</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* 1. KPI Highlights */}
                <KPIHighlights />

                {/* 2. Main Content Grid (Operations Feed + Priority Alerts) */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Left 2 Cols: Operations Feed with explicit agent names */}
                  <div className="lg:col-span-2">
                    <OperationsFeed />
                  </div>

                  {/* Right 1 Col: Priority Alerts & Aide-mémoire */}
                  <div className="lg:col-span-1 space-y-6">
                    <PriorityAlerts />
                    <AdminMemoBoard />
                  </div>
                </div>

                {/* 3. Modular Tabbed Section for Quick Access & Operations */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 p-5 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                        Vue d'Ensemble Modulaire par Pôles
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Aperçu interactif des 4 piliers métier de Cab-Appuis.
                      </p>
                    </div>

                    {/* Segmented Tab Controller */}
                    <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-700/80 p-1 text-xs border border-slate-200 dark:border-slate-700">
                      <button
                        onClick={() => setEmbeddedTab('inscriptions')}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                          embeddedTab === 'inscriptions'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Users className="h-3.5 w-3.5" />
                        <span>Scolarité</span>
                      </button>

                      <button
                        onClick={() => setEmbeddedTab('paiements')}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                          embeddedTab === 'paiements'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        <span>Caisse & Reçus</span>
                      </button>

                      <button
                        onClick={() => setEmbeddedTab('depenses')}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                          embeddedTab === 'depenses'
                            ? 'bg-rose-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>Dépenses & Caisse</span>
                      </button>

                      <button
                        onClick={() => setEmbeddedTab('concours')}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                          embeddedTab === 'concours'
                            ? 'bg-purple-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <GraduationCap className="h-3.5 w-3.5" />
                        <span>Concours</span>
                      </button>

                      <button
                        onClick={() => setEmbeddedTab('boutique')}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                          embeddedTab === 'boutique'
                            ? 'bg-amber-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Package className="h-3.5 w-3.5" />
                        <span>Boutique</span>
                      </button>
                    </div>
                  </div>

                  {/* Embedded Tab Display */}
                  <div className="mt-4">
                    {embeddedTab === 'inscriptions' && <InscriptionsTab />}
                    {embeddedTab === 'paiements' && <PaiementsTab />}
                    {embeddedTab === 'depenses' && <DepensesCaisseTab />}
                    {embeddedTab === 'concours' && <ConcoursTab />}
                    {embeddedTab === 'boutique' && <BoutiqueTab />}
                  </div>
                </div>
              </>
            )}

            {/* DIRECT FULL TABS */}
            {currentTab === 'inscriptions' && <InscriptionsTab />}
            {currentTab === 'suivi' && <SuiviPedagogiqueTab />}
            {currentTab === 'paiements' && <PaiementsTab />}
            {currentTab === 'depenses' && <DepensesCaisseTab />}
            {currentTab === 'concours' && <ConcoursTab />}
            {currentTab === 'formations' && <FormationsTab />}
            {currentTab === 'encadreurs' && <EncadreursTab />}
            {currentTab === 'emploi_du_temps' && <EmploiDuTempsTab />}
            {currentTab === 'supervision' && (
              <SessionSupervisionView onOpenTimetables={() => setCurrentTab('encadreurs')} />
            )}
            {currentTab === 'boutique' && <BoutiqueTab />}
            {currentTab === 'settings' && <SettingsTab />}
          </div>
        </main>
      </div>

      {/* Global Interactive Modals & Drawers */}
      <NewEnrollmentModal />
      <PedagogicalFollowUpModal />
      <FormationModal />
      <NewPaymentModal />
      <NewExpenseModal />
      <CashLoanModal />
      <NewSupplySaleModal />
      <NewProductModal />
      <RestockModal />
      <NewExamDossierModal />
      <ReceiptModal />
      <StopTutoringModal />
      <AssignTutorModal
        isOpen={isAssignModalOpen}
        onClose={() => {
          setIsAssignModalOpen(false);
          setSelectedStudentForAssignment(null);
          setSelectedTutorForAssignment(null);
        }}
        initialStudent={selectedStudentForAssignment}
        initialTutor={selectedTutorForAssignment}
      />
      <SyncDrawerModal />
      <PayTutorSalaryModal
        isOpen={isPaySalaryModalOpen}
        onClose={() => {
          setIsPaySalaryModalOpen(false);
          setSelectedTutorForSalary(null);
        }}
        tutor={selectedTutorForSalary}
      />
      <GlobalSearchPalette />
      <Toast />
      <OfflineIndicator />
      <DailyDashboardPrintPortal
        isOpen={isPrintingDailyReport}
        students={students || []}
        payments={payments || []}
        expenses={expenses || []}
        salaryPayments={salaryPayments || []}
        cashLoans={cashLoans || []}
        campusName={campus}
        agentName={currentUser?.fullName}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <DashboardContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
