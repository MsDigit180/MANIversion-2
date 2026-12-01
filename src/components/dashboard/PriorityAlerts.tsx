import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Send,
  FileCheck,
  ShoppingCart,
  CheckCircle2,
  X,
  Clock,
  ArrowRight,
  UserX,
  BellRing,
  MessageCircle,
  Copy,
  Check,
  CreditCard,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  CalendarClock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PriorityAlert } from '../../types';
import {
  AutoReminderStudent,
  getCurrentYearMonth,
  getStudentsEligibleForAutoReminder,
} from '../../utils/financialUtils';
import { generateMonthlyInvoices, getWhatsAppDirectLink } from '../../utils/invoiceUtils';

function buildReminderMessage(item: AutoReminderStudent): string {
  const { student, lastPaymentDate, daysSinceLastPayment, remainingAmount, schedule } = item;
  const cycleLabel = schedule.cycleMonthLabel || 'du mois en cours';
  const delayInfo = lastPaymentDate
    ? `dernier paiement le ${lastPaymentDate} (il y a ${daysSinceLastPayment} jours)`
    : `aucun règlement enregistré depuis ${daysSinceLastPayment} jours`;

  return (
    `CAB-APPUIS : Cher(e) ${student.guardianName || 'Parent'}, ` +
    `le dossier d'encadrement de ${student.fullName} (${student.level}) est en attente de règlement ` +
    `(${remainingAmount.toLocaleString('fr-FR')} FCFA pour ${cycleLabel} · ${delayInfo}). ` +
    `Dépôt Nita / Amana : +227 92 28 57 37. Merci.`
  );
}

export const PriorityAlerts: React.FC = () => {
  const {
    alerts,
    dismissAlert,
    showToast,
    setCurrentTab,
    students,
    payments,
    setIsNewPaymentModalOpen,
    setFamilyPaymentTargetParent,
    sessionSupervisions,
    markSessionCatchUpDone,
    setSupervisionViewMode,
  } = useApp();

  const [showAllReminders, setShowAllReminders] = useState(false);
  const [showAllCatchUps, setShowAllCatchUps] = useState(false);
  const [copiedStudentId, setCopiedStudentId] = useState<string | null>(null);

  const safeAlerts = alerts || [];

  const pendingCatchUps = useMemo(
    () =>
      (sessionSupervisions || [])
        .filter((s) => s && s.supervisionStatus === 'À rattraper' && s.catchUpStatus !== 'Rattrapé')
        .sort((a, b) => (b.dateISO || '').localeCompare(a.dateISO || '')),
    [sessionSupervisions]
  );

  const visibleCatchUps = showAllCatchUps
    ? pendingCatchUps
    : pendingCatchUps.slice(0, 4);

  const autoReminderStudents = useMemo(
    () => getStudentsEligibleForAutoReminder(students || [], payments || []),
    [students, payments]
  );

  const totalPrioritiesCount =
    safeAlerts.length +
    (autoReminderStudents.length > 0 ? autoReminderStudents.length : 0) +
    pendingCatchUps.length;

  const visibleReminders = showAllReminders
    ? autoReminderStudents
    : autoReminderStudents.slice(0, 4);

  const handleCopyReminder = (item: AutoReminderStudent) => {
    const text = buildReminderMessage(item);
    navigator.clipboard?.writeText(text);
    setCopiedStudentId(item.student.id);
    showToast(`Message de relance copié pour ${item.student.fullName}.`, 'success');
    setTimeout(() => setCopiedStudentId(null), 2500);
  };

  const handleQuickPayStudent = (item: AutoReminderStudent) => {
    setFamilyPaymentTargetParent({
      guardianName: item.student.guardianName,
      guardianPhone: item.student.guardianPhone || '',
      studentIds: [item.student.id],
    });
    setIsNewPaymentModalOpen(true);
  };

  const handleAction = (alert: PriorityAlert) => {
    switch (alert.actionKey) {
      case 'relances': {
        const currentMonthInvoices = generateMonthlyInvoices(
          students || [],
          getCurrentYearMonth(),
          { groupByFamily: true, payments: payments || [] }
        );
        const unpaidFamiliesCount = currentMonthInvoices.filter((inv) => inv.netDue > 0).length;
        showToast(
          `Campagne de relances SMS & WhatsApp prête pour ${unpaidFamiliesCount} famille(s) active(s) du mois en cours (élèves en arrêt exclus).`,
          'success'
        );
        setCurrentTab('paiements');
        break;
      }
      case 'pieces':
        setCurrentTab('concours');
        showToast('Redirection vers les candidatures en attente de pièces.', 'info');
        break;
      case 'reassort':
        setCurrentTab('boutique');
        showToast('Ouverture de la gestion des stocks et réassort.', 'info');
        break;
      case 'suspensions':
        setCurrentTab('inscriptions');
        showToast('Redirection vers le registre des élèves et arrêts d\'encadrement.', 'info');
        break;
      default:
        showToast('Action prise en compte.', 'success');
    }
  };

  const getUrgencyBadge = (urgency: PriorityAlert['urgency']) => {
    switch (urgency) {
      case 'critique':
        return (
          <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 px-2 py-0.5 rounded">
            Urgent
          </span>
        );
      case 'attention':
        return (
          <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 px-2 py-0.5 rounded">
            À traiter
          </span>
        );
      default:
        return (
          <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20 px-2 py-0.5 rounded">
            Info
          </span>
        );
    }
  };

  const getIcon = (actionKey: string) => {
    switch (actionKey) {
      case 'relances':
        return <Send className="h-4 w-4 text-rose-500 dark:text-rose-400" />;
      case 'pieces':
        return <FileCheck className="h-4 w-4 text-amber-500 dark:text-amber-400" />;
      case 'reassort':
        return <ShoppingCart className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />;
      case 'suspensions':
        return <UserX className="h-4 w-4 text-rose-500 dark:text-rose-400" />;
      default:
        return <AlertTriangle className="h-4 w-4 text-amber-500 dark:text-amber-400" />;
    }
  };

  return (
    <section
      aria-label="Priorités et relances automatiques"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
            Priorités · Alertes &amp; Relances
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Relance automatique (&gt; 30 jours) et dossiers prioritaires.
          </p>
        </div>

        <span className="rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
          {totalPrioritiesCount} actif{totalPrioritiesCount > 1 ? 's' : ''}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {/* Suivi Pédagogique : Séances marquées "À rattraper" */}
        {pendingCatchUps.length > 0 && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/20 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-500/30 shadow-xs">
                  <CalendarClock className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Suivi pédagogique · À rattraper
                  </h3>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {pendingCatchUps.length} séance{pendingCatchUps.length > 1 ? 's' : ''} en attente de rattrapage
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 dark:border-rose-500/40 bg-rose-100 dark:bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:text-rose-300 whitespace-nowrap shrink-0">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                <span>{pendingCatchUps.length} à rattraper</span>
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {visibleCatchUps.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 p-2.5 transition-colors hover:border-rose-300 dark:hover:border-rose-500/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {rec.groupName || rec.studentName}
                        </span>
                        <span className="rounded bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                          {rec.subject}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        {rec.dayOfWeek} {rec.dateFr} · {rec.startTime}–{rec.endTime} · {rec.tutorName}
                      </p>
                      {rec.reason && (
                        <p className="mt-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300 truncate">
                          Motif : {rec.reason}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => markSessionCatchUpDone(rec.id)}
                      title="Marquer cette séance comme rattrapée"
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2 py-1 text-[10px] font-semibold text-white transition-colors shrink-0 cursor-pointer"
                    >
                      <Check className="h-3 w-3" />
                      <span>Rattrapé</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 pt-2.5 border-t border-rose-200/80 dark:border-rose-500/20 flex items-center justify-between gap-2">
              {pendingCatchUps.length > 4 ? (
                <button
                  type="button"
                  onClick={() => setShowAllCatchUps((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-800 dark:text-rose-300 hover:underline cursor-pointer"
                >
                  {showAllCatchUps ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      <span>Réduire la liste</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>Voir les {pendingCatchUps.length} séances</span>
                    </>
                  )}
                </button>
              ) : (
                <span className="text-[10px] text-rose-700 dark:text-rose-400">
                  Contrôle emploi du temps
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  setSupervisionViewMode('catchups');
                  setCurrentTab('supervision');
                }}
                className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>Gérer les rattrapages</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {/* Relance automatique (> 30 jours depuis le dernier paiement) */}
        {autoReminderStudents.length > 0 && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-500/30 shadow-xs">
                  <BellRing className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Relance automatique
                  </h3>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {autoReminderStudents.length} élève{autoReminderStudents.length > 1 ? 's' : ''} · dernier paiement &gt; 30j
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-500/40 bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0">
                <Clock className="h-3 w-3" />
                <span>En attente de règlement</span>
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {visibleReminders.map((item) => {
                const whatsappMsg = buildReminderMessage(item);
                const hasPhone = Boolean((item.student.guardianPhone || '').replace(/[^\d]/g, ''));

                return (
                  <div
                    key={item.student.id}
                    className="rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 p-2.5 transition-colors hover:border-amber-300 dark:hover:border-amber-500/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {item.student.fullName}
                          </span>
                          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            ({item.student.level})
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {item.hasPaymentHistory && item.lastPaymentDate
                            ? `Dernier paiement : ${item.lastPaymentDate} (${item.daysSinceLastPayment}j)`
                            : `Aucun règlement reçu (${item.daysSinceLastPayment}j)`}
                        </p>
                      </div>

                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0">
                        En attente de règlement
                      </span>
                    </div>

                    <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div className="min-w-0 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          {item.remainingAmount.toLocaleString('fr-FR')} FCFA
                        </span>
                        <span className="mx-1" aria-hidden="true">·</span>
                        <span className="truncate">{item.student.guardianName}</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {hasPhone && (
                          <a
                            href={getWhatsAppDirectLink(item.student.guardianPhone, whatsappMsg)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              showToast(
                                `Relance WhatsApp ouverte pour ${item.student.guardianName}.`,
                                'info'
                              )
                            }
                            title={`Envoyer une relance WhatsApp à ${item.student.guardianName}`}
                            className="flex h-6 w-6 items-center justify-center rounded-md border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                          >
                            <MessageCircle className="h-3 w-3" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => handleCopyReminder(item)}
                          title="Copier le SMS de relance"
                          className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                        >
                          {copiedStudentId === item.student.id ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleQuickPayStudent(item)}
                          title="Encaisser le règlement"
                          className="flex items-center gap-1 rounded-md bg-indigo-600 hover:bg-indigo-500 px-2 py-1 text-[10px] font-semibold text-white transition-colors cursor-pointer"
                        >
                          <CreditCard className="h-3 w-3" />
                          <span>Régler</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 pt-2.5 border-t border-amber-200/80 dark:border-amber-500/20 flex items-center justify-between gap-2">
              {autoReminderStudents.length > 4 ? (
                <button
                  type="button"
                  onClick={() => setShowAllReminders((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  {showAllReminders ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      <span>Réduire la liste</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>Voir les {autoReminderStudents.length} élèves</span>
                    </>
                  )}
                </button>
              ) : (
                <span className="text-[10px] text-amber-700 dark:text-amber-400">
                  Élèves actifs uniquement
                </span>
              )}

              <button
                type="button"
                onClick={() => setCurrentTab('paiements')}
                className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
              >
                <span>Gérer en caisse</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {/* Alertes administratives complémentaires */}
        {safeAlerts.length === 0 && autoReminderStudents.length === 0 && pendingCatchUps.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2 opacity-80" />
            <p className="font-medium text-slate-700 dark:text-slate-300">
              Aucune priorité ou relance en suspens
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Relance automatique active : aucun élève à plus de 30 jours sans règlement.
            </p>
          </div>
        ) : (
          safeAlerts.map((alert) => (
            <div
              key={alert.id}
              className="group relative rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 p-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-all"
            >
              {/* Top row: Icon, title, badge, dismiss */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
                    {getIcon(alert.actionKey)}
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {alert.title}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {getUrgencyBadge(alert.urgency)}
                  <button
                    onClick={() => dismissAlert(alert.id)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 transition-colors"
                    title="Masquer l'alerte"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Description */}
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {alert.description}
              </p>

              {/* Action Button */}
              <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <button
                  onClick={() => handleAction(alert)}
                  className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                >
                  <span>{alert.actionLabel}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>

                <span className="text-[10px] text-slate-400">
                  Pôle {alert.pillar}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
};

