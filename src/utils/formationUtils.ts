import {
  Formation,
  FormationEnrollment,
  FormationEnrollmentStatus,
  FormationFormat,
  FormationStatus,
} from '../types';
import { formatISODateToFrench } from './dateUtils';

export const FORMATION_CATEGORIES = [
  'Informatique & Bureautique',
  'Prépa Concours Intensif',
  'Langues & Communication',
  'Méthodologie & Examen',
  'Gestion & Comptabilité',
  'Atelier Spécialisé',
] as const;

export const FORMATION_FORMATS: FormationFormat[] = [
  'Présentiel',
  'En ligne',
  'Hybride',
];

export const FORMATION_LEVELS = [
  'Tous niveaux',
  'Débutant',
  'Intermédiaire',
  'Avancé',
  'Élèves Primaire / Collège',
  'Lycéens / Bacheliers',
  'Étudiants & Professionnels',
] as const;

export const FORMATION_STATUSES: FormationStatus[] = [
  'Planifiée',
  'Inscriptions ouvertes',
  'En cours',
  'Terminée',
  'Annulée',
];

export const FORMATION_ENROLLMENT_STATUSES: FormationEnrollmentStatus[] = [
  'Inscrit',
  'Confirmé',
  'Certifié',
  'Abandon',
];

export function generateNextFormationCode(formations: Formation[]): string {
  const year = new Date().getFullYear();
  const prefix = `FORM-${year}-`;
  let maxSeq = 0;
  for (const f of formations || []) {
    if ((f.code || '').startsWith(prefix)) {
      const suffix = parseInt(f.code.slice(prefix.length), 10);
      if (!Number.isNaN(suffix) && suffix > maxSeq) {
        maxSeq = suffix;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function getFormationStatusStyle(status: FormationStatus): {
  bg: string;
  text: string;
  border: string;
  dot: string;
} {
  switch (status) {
    case 'Inscriptions ouvertes':
      return {
        bg: 'bg-emerald-50 dark:bg-emerald-500/10',
        text: 'text-emerald-700 dark:text-emerald-300',
        border: 'border-emerald-200 dark:border-emerald-500/30',
        dot: 'bg-emerald-500',
      };
    case 'En cours':
      return {
        bg: 'bg-indigo-50 dark:bg-indigo-500/10',
        text: 'text-indigo-700 dark:text-indigo-300',
        border: 'border-indigo-200 dark:border-indigo-500/30',
        dot: 'bg-indigo-500',
      };
    case 'Planifiée':
      return {
        bg: 'bg-sky-50 dark:bg-sky-500/10',
        text: 'text-sky-700 dark:text-sky-300',
        border: 'border-sky-200 dark:border-sky-500/30',
        dot: 'bg-sky-500',
      };
    case 'Terminée':
      return {
        bg: 'bg-slate-100 dark:bg-slate-700/60',
        text: 'text-slate-700 dark:text-slate-300',
        border: 'border-slate-200 dark:border-slate-600',
        dot: 'bg-slate-400',
      };
    case 'Annulée':
      return {
        bg: 'bg-rose-50 dark:bg-rose-500/10',
        text: 'text-rose-700 dark:text-rose-300',
        border: 'border-rose-200 dark:border-rose-500/30',
        dot: 'bg-rose-500',
      };
  }
}

export function getFormationFormatStyle(format: FormationFormat): string {
  switch (format) {
    case 'Présentiel':
      return 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30';
    case 'En ligne':
      return 'bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30';
    case 'Hybride':
      return 'bg-purple-50 dark:bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/30';
  }
}

export interface FormationStats {
  formation: Formation;
  enrollments: FormationEnrollment[];
  activeEnrollments: FormationEnrollment[];
  enrolledCount: number;
  remainingSeats: number;
  fillRate: number;
  totalUnitPrice: number;
  expectedRevenue: number;
  collectedRevenue: number;
  remainingRevenue: number;
  certifiedCount: number;
}

export function computeFormationStats(
  formation: Formation,
  allEnrollments: FormationEnrollment[]
): FormationStats {
  const enrollments = (allEnrollments || [])
    .filter((e) => e && e.formationId === formation.id)
    .sort((a, b) => (b.enrolledAt || '').localeCompare(a.enrolledAt || ''));

  const activeEnrollments = enrollments.filter((e) => e.status !== 'Abandon');
  const enrolledCount = activeEnrollments.length;
  const maxCap = Math.max(1, formation.maxCapacity || 1);
  const remainingSeats = Math.max(0, maxCap - enrolledCount);
  const fillRate = Math.min(100, Math.round((enrolledCount / maxCap) * 100));

  const totalUnitPrice =
    Math.max(0, Number(formation.fee || 0)) +
    Math.max(0, Number(formation.registrationFee || 0));

  const expectedRevenue = activeEnrollments.reduce(
    (sum, e) => sum + Math.max(0, Number(e.agreedFee || 0)),
    0
  );
  const collectedRevenue = enrollments.reduce(
    (sum, e) => sum + Math.max(0, Number(e.paidAmount || 0)),
    0
  );
  const remainingRevenue = Math.max(0, expectedRevenue - collectedRevenue);
  const certifiedCount = activeEnrollments.filter((e) => e.status === 'Certifié').length;

  return {
    formation,
    enrollments,
    activeEnrollments,
    enrolledCount,
    remainingSeats,
    fillRate,
    totalUnitPrice,
    expectedRevenue,
    collectedRevenue,
    remainingRevenue,
    certifiedCount,
  };
}

export interface FormationsDashboardSummary {
  totalFormationsCount: number;
  activeFormationsCount: number;
  openCount: number;
  ongoingCount: number;
  plannedCount: number;
  upcomingSessions: FormationStats[];
  upcomingSessionsCount: number;
  upcomingEnrolledSeats: number;
  upcomingTotalCapacity: number;
  upcomingRemainingSeats: number;
  upcomingFillRate: number;
  upcomingExpectedRevenue: number;
  upcomingCollectedRevenue: number;
}

export function computeFormationsDashboardSummary(
  formations: Formation[],
  allEnrollments: FormationEnrollment[],
  referenceDateISO?: string
): FormationsDashboardSummary {
  const safeFormations = (formations || []).filter(Boolean);
  const safeEnrollments = (allEnrollments || []).filter(Boolean);

  const now = new Date();
  const todayISO =
    referenceDateISO ||
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;

  const allStats = safeFormations.map((f) => computeFormationStats(f, safeEnrollments));

  const openCount = allStats.filter(
    (s) => s.formation.status === 'Inscriptions ouvertes'
  ).length;
  const ongoingCount = allStats.filter((s) => s.formation.status === 'En cours').length;
  const plannedCount = allStats.filter((s) => s.formation.status === 'Planifiée').length;
  const activeFormationsCount = openCount + ongoingCount + plannedCount;

  const upcomingSessions = allStats
    .filter((s) => {
      const { status, startDate } = s.formation;
      if (status === 'Terminée' || status === 'Annulée') return false;
      return status === 'Planifiée' || (Boolean(startDate) && startDate >= todayISO);
    })
    .sort((a, b) => (a.formation.startDate || '').localeCompare(b.formation.startDate || ''));

  const upcomingEnrolledSeats = upcomingSessions.reduce(
    (sum, s) => sum + s.enrolledCount,
    0
  );
  const upcomingTotalCapacity = upcomingSessions.reduce(
    (sum, s) => sum + Math.max(1, Number(s.formation.maxCapacity) || 0),
    0
  );
  const upcomingRemainingSeats = Math.max(0, upcomingTotalCapacity - upcomingEnrolledSeats);
  const upcomingFillRate =
    upcomingTotalCapacity > 0
      ? Math.min(100, Math.round((upcomingEnrolledSeats / upcomingTotalCapacity) * 100))
      : 0;
  const upcomingExpectedRevenue = upcomingSessions.reduce(
    (sum, s) => sum + s.expectedRevenue,
    0
  );
  const upcomingCollectedRevenue = upcomingSessions.reduce(
    (sum, s) => sum + s.collectedRevenue,
    0
  );

  return {
    totalFormationsCount: allStats.length,
    activeFormationsCount,
    openCount,
    ongoingCount,
    plannedCount,
    upcomingSessions,
    upcomingSessionsCount: upcomingSessions.length,
    upcomingEnrolledSeats,
    upcomingTotalCapacity,
    upcomingRemainingSeats,
    upcomingFillRate,
    upcomingExpectedRevenue,
    upcomingCollectedRevenue,
  };
}

export function exportFormationParticipantsCSV(
  formation: Formation,
  enrollments: FormationEnrollment[]
): void {
  const escapeCsv = (val: string | number | boolean | undefined | null) => {
    const str = val === undefined || val === null ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const headers = [
    'N° Inscription',
    'Code Formation',
    'Formation',
    'Participant',
    'Téléphone',
    'Email',
    'Profil',
    'Tarif Appliqué (FCFA)',
    'Remise (FCFA)',
    'Payé (FCFA)',
    'Reste (FCFA)',
    'Statut Paiement',
    'Statut Formation',
    'N° Attestation',
    "Date d'inscription",
  ];

  const rows = enrollments.map((e) => [
    escapeCsv(e.enrollmentNumber),
    escapeCsv(formation.code),
    escapeCsv(formation.title),
    escapeCsv(e.participantName),
    escapeCsv(e.participantPhone),
    escapeCsv(e.participantEmail || ''),
    escapeCsv(e.participantProfile || ''),
    escapeCsv(e.agreedFee),
    escapeCsv(e.discountAmount || 0),
    escapeCsv(e.paidAmount),
    escapeCsv(Math.max(0, e.agreedFee - e.paidAmount)),
    escapeCsv(e.paymentStatus),
    escapeCsv(e.status),
    escapeCsv(e.certificateNumber || ''),
    escapeCsv(formatISODateToFrench(e.enrolledAt)),
  ]);

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsv).join(';'), ...rows.map((r) => r.join(';'))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeCode = (formation.code || 'formation').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  link.href = url;
  link.download = `participants_${safeCode}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
