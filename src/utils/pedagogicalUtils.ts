import {
  MasteryLevel,
  PedagogicalFollowUp,
  SessionSupervision,
  Student,
  Tutor,
} from '../types';
import { formatISODateToFrench } from './dateUtils';
import { getStudentPedagogicalCoverage, isPrimaryStudent } from './tutorAssignmentValidation';

export const FOLLOW_UP_TYPES: PedagogicalFollowUp['followUpType'][] = [
  'Évaluation',
  'Bilan Pédagogique',
  'Suivi Comportement',
  'Alerte Difficulté',
  'Entretien Parent',
];

export const MASTERY_LEVELS: MasteryLevel[] = [
  'Acquis',
  "En cours d'acquisition",
  'À consolider',
  'Fragile',
];

export const PARTICIPATION_LEVELS = [
  'Excellente',
  'Active',
  'Moyenne',
  'Passive',
] as const;

export const HOMEWORK_COMPLETIONS = ['Régulier', 'Partiel', 'Non fait'] as const;

export function getCurrentPedagogicalPeriodOptions(): string[] {
  const now = new Date();
  const year = now.getFullYear();
  const monthName = now.toLocaleString('fr-FR', { month: 'long' });
  const currentMonthLabel = `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${year}`;

  const prev = new Date(year, now.getMonth() - 1, 1);
  const prevMonthName = prev.toLocaleString('fr-FR', { month: 'long' });
  const prevMonthLabel = `${prevMonthName.charAt(0).toUpperCase() + prevMonthName.slice(1)} ${prev.getFullYear()}`;

  return [
    currentMonthLabel,
    prevMonthLabel,
    '1er Trimestre',
    '2ème Trimestre',
    '3ème Trimestre',
    '1er Semestre',
    '2ème Semestre',
    'Préparation Examen Blanc',
  ];
}

export function getMasteryBadgeStyle(level?: MasteryLevel): {
  bg: string;
  text: string;
  border: string;
  dot: string;
} {
  switch (level) {
    case 'Acquis':
      return {
        bg: 'bg-emerald-50 dark:bg-emerald-500/10',
        text: 'text-emerald-700 dark:text-emerald-300',
        border: 'border-emerald-200 dark:border-emerald-500/30',
        dot: 'bg-emerald-500',
      };
    case "En cours d'acquisition":
      return {
        bg: 'bg-indigo-50 dark:bg-indigo-500/10',
        text: 'text-indigo-700 dark:text-indigo-300',
        border: 'border-indigo-200 dark:border-indigo-500/30',
        dot: 'bg-indigo-500',
      };
    case 'À consolider':
      return {
        bg: 'bg-amber-50 dark:bg-amber-500/10',
        text: 'text-amber-700 dark:text-amber-300',
        border: 'border-amber-200 dark:border-amber-500/30',
        dot: 'bg-amber-500',
      };
    case 'Fragile':
      return {
        bg: 'bg-rose-50 dark:bg-rose-500/10',
        text: 'text-rose-700 dark:text-rose-300',
        border: 'border-rose-200 dark:border-rose-500/30',
        dot: 'bg-rose-500',
      };
    default:
      return {
        bg: 'bg-slate-100 dark:bg-slate-800',
        text: 'text-slate-600 dark:text-slate-300',
        border: 'border-slate-200 dark:border-slate-700',
        dot: 'bg-slate-400',
      };
  }
}

export function getFollowUpTypeBadgeStyle(type: PedagogicalFollowUp['followUpType']): string {
  switch (type) {
    case 'Évaluation':
      return 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30';
    case 'Bilan Pédagogique':
      return 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30';
    case 'Suivi Comportement':
      return 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30';
    case 'Alerte Difficulté':
      return 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30';
    case 'Entretien Parent':
      return 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/30';
  }
}

export interface SubjectPedagogicalStat {
  subject: string;
  tutorName?: string;
  tutorId?: string;
  tutorAvatar?: string;
  isTutorAssigned: boolean;
  entriesCount: number;
  averageScore: number | null;
  latestScore: number | null;
  latestMastery?: MasteryLevel;
  latestDateFr?: string;
}

export interface StudentPedagogicalSummary {
  student: Student;
  followUps: PedagogicalFollowUp[];
  latestFollowUp: PedagogicalFollowUp | null;
  followUpsCount: number;
  scoredCount: number;
  averageScore: number | null;
  latestScore: number | null;
  scoreDelta: number | null;
  latestMastery: MasteryLevel | null;
  hasDifficultyAlert: boolean;
  hasLowAverage: boolean;
  hasUnnotifiedAlert: boolean;
  isPedagogicalAlert: boolean;
  alertReasons: string[];
  parentNotifiedCount: number;
  pendingParentNotificationCount: number;
  // Correlation with SessionSupervision
  sessionsDoneCount: number;
  sessionsToCatchUpPendingCount: number;
  sessionsCaughtUpCount: number;
  totalSupervisedSessions: number;
  attendanceRate: number | null;
  relevantSupervisions: SessionSupervision[];
  // Subject coverage + academic progress combined
  subjectStats: SubjectPedagogicalStat[];
}

export function sortFollowUpsDescending(list: PedagogicalFollowUp[]): PedagogicalFollowUp[] {
  return [...(list || [])].sort((a, b) => {
    const dCmp = (b.dateISO || '').localeCompare(a.dateISO || '');
    if (dCmp !== 0) return dCmp;
    return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
  });
}

export function computeStudentPedagogicalSummary(
  student: Student,
  allFollowUps: PedagogicalFollowUp[],
  allSupervisions: SessionSupervision[],
  tutors: Tutor[]
): StudentPedagogicalSummary {
  const followUps = sortFollowUpsDescending(
    (allFollowUps || []).filter((f) => f && f.studentId === student.id)
  );

  const latestFollowUp = followUps[0] || null;
  const scoredFollowUps = followUps.filter(
    (f) => typeof f.score === 'number' && !Number.isNaN(f.score)
  );
  const scoredCount = scoredFollowUps.length;
  const averageScore =
    scoredCount > 0
      ? Math.round(
          (scoredFollowUps.reduce((acc, f) => acc + ((f.score ?? 0) * 20) / (f.maxScore || 20), 0) /
            scoredCount) *
            10
        ) / 10
      : null;

  const latestScore =
    scoredCount > 0
      ? Math.round((((scoredFollowUps[0].score ?? 0) * 20) / (scoredFollowUps[0].maxScore || 20)) * 10) /
        10
      : null;
  const previousScore =
    scoredCount > 1
      ? Math.round((((scoredFollowUps[1].score ?? 0) * 20) / (scoredFollowUps[1].maxScore || 20)) * 10) /
        10
      : null;
  const scoreDelta =
    latestScore !== null && previousScore !== null
      ? Math.round((latestScore - previousScore) * 10) / 10
      : null;

  const latestMastery = latestFollowUp?.masteryLevel || null;

  // Correlate with SessionSupervision (either direct studentId or shared groupId)
  const relevantSupervisions = (allSupervisions || [])
    .filter((sup) => {
      if (!sup) return false;
      if (sup.studentId === student.id) return true;
      if (student.groupId && sup.groupId) {
        return sup.groupId.trim().toLowerCase() === student.groupId.trim().toLowerCase();
      }
      return false;
    })
    .sort((a, b) => (b.dateISO || '').localeCompare(a.dateISO || ''));

  const sessionsDoneCount = relevantSupervisions.filter(
    (s) => s.supervisionStatus === 'Fait'
  ).length;
  const sessionsToCatchUpPendingCount = relevantSupervisions.filter(
    (s) => s.supervisionStatus === 'À rattraper' && s.catchUpStatus !== 'Rattrapé'
  ).length;
  const sessionsCaughtUpCount = relevantSupervisions.filter(
    (s) => s.supervisionStatus === 'À rattraper' && s.catchUpStatus === 'Rattrapé'
  ).length;
  const totalSupervisedSessions = relevantSupervisions.length;
  const completedCount = sessionsDoneCount + sessionsCaughtUpCount;
  const attendanceRate =
    totalSupervisedSessions > 0
      ? Math.round((completedCount / totalSupervisedSessions) * 100)
      : null;

  const hasDifficultyAlert =
    latestMastery === 'Fragile' ||
    (latestFollowUp?.followUpType === 'Alerte Difficulté' && latestMastery !== 'Acquis');
  const hasLowAverage = averageScore !== null && averageScore < 10;
  const hasUnnotifiedAlert = followUps.some(
    (f) =>
      (f.masteryLevel === 'Fragile' || f.followUpType === 'Alerte Difficulté') && !f.parentNotified
  );

  const alertReasons: string[] = [];
  if (latestMastery === 'Fragile') alertReasons.push('Niveau Fragile');
  if (latestFollowUp?.followUpType === 'Alerte Difficulté') alertReasons.push('Alerte difficulté signalée');
  if (hasLowAverage) alertReasons.push(`Moyenne < 10/20 (${averageScore?.toFixed(1)})`);
  if (sessionsToCatchUpPendingCount > 0) {
    alertReasons.push(
      `${sessionsToCatchUpPendingCount} séance${sessionsToCatchUpPendingCount > 1 ? 's' : ''} à rattraper`
    );
  }

  const isPedagogicalAlert =
    student.tutoringStatus === 'Actif' &&
    (hasDifficultyAlert || hasLowAverage || sessionsToCatchUpPendingCount >= 2);

  const parentNotifiedCount = followUps.filter((f) => f.parentNotified).length;
  const pendingParentNotificationCount = followUps.filter((f) => !f.parentNotified).length;

  // Build subject-level breakdown combining enrolled subjects + tutor coverage + follow-up entries
  const coverage = getStudentPedagogicalCoverage(student, tutors);
  const isPrim = isPrimaryStudent(student);
  const subjectSet = new Set<string>(student.subjects || []);
  for (const fu of followUps) {
    if (fu.subject && fu.subject !== 'Bilan Général' && fu.subject !== 'Toutes matières') {
      subjectSet.add(fu.subject);
    }
  }
  if (subjectSet.size === 0 && isPrim) {
    subjectSet.add('Socle Primaire');
  }

  const subjectStats: SubjectPedagogicalStat[] = Array.from(subjectSet).map((subj) => {
    const cov = coverage.find(
      (c) => c.subject.trim().toLowerCase() === subj.trim().toLowerCase()
    ) || (isPrim ? coverage[0] : undefined);

    const subjFollowUps = followUps.filter(
      (f) => f.subject.trim().toLowerCase() === subj.trim().toLowerCase()
    );
    const subjScored = subjFollowUps.filter(
      (f) => typeof f.score === 'number' && !Number.isNaN(f.score)
    );
    const avg =
      subjScored.length > 0
        ? Math.round(
            (subjScored.reduce((acc, f) => acc + ((f.score ?? 0) * 20) / (f.maxScore || 20), 0) /
              subjScored.length) *
              10
          ) / 10
        : null;
    const latestSubjScore =
      subjScored.length > 0
        ? Math.round((((subjScored[0].score ?? 0) * 20) / (subjScored[0].maxScore || 20)) * 10) / 10
        : null;

    return {
      subject: subj,
      tutorName: cov?.tutorName,
      tutorId: cov?.tutor?.id,
      tutorAvatar: cov?.tutorAvatar,
      isTutorAssigned: Boolean(cov?.isAssigned),
      entriesCount: subjFollowUps.length,
      averageScore: avg,
      latestScore: latestSubjScore,
      latestMastery: subjFollowUps[0]?.masteryLevel,
      latestDateFr: subjFollowUps[0]?.dateFr || (subjFollowUps[0]?.dateISO ? formatISODateToFrench(subjFollowUps[0].dateISO) : undefined),
    };
  });

  return {
    student,
    followUps,
    latestFollowUp,
    followUpsCount: followUps.length,
    scoredCount,
    averageScore,
    latestScore,
    scoreDelta,
    latestMastery,
    hasDifficultyAlert,
    hasLowAverage,
    hasUnnotifiedAlert,
    isPedagogicalAlert,
    alertReasons,
    parentNotifiedCount,
    pendingParentNotificationCount,
    sessionsDoneCount,
    sessionsToCatchUpPendingCount,
    sessionsCaughtUpCount,
    totalSupervisedSessions,
    attendanceRate,
    relevantSupervisions,
    subjectStats,
  };
}

export function exportPedagogicalFollowUpsCSV(
  followUps: PedagogicalFollowUp[],
  filenamePrefix = 'suivi_pedagogique_cab_appuis'
): void {
  const escapeCsv = (val: string | number | boolean | undefined | null) => {
    const str = val === undefined || val === null ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const headers = [
    'Date',
    'Période',
    'Matricule',
    'Élève',
    'Niveau',
    'Matière',
    'Encadreur',
    'Type de suivi',
    'Note (/20)',
    'Maîtrise',
    'Participation',
    'Devoirs',
    'Parent informé',
    'Observations',
    'Points forts',
    'Points à améliorer',
    "Plan d'action",
    'Agent',
  ];

  const rows = sortFollowUpsDescending(followUps).map((f) => [
    escapeCsv(f.dateFr || formatISODateToFrench(f.dateISO)),
    escapeCsv(f.periodLabel),
    escapeCsv(f.studentMatricule || ''),
    escapeCsv(f.studentName),
    escapeCsv(f.studentLevel),
    escapeCsv(f.subject),
    escapeCsv(f.tutorName || '—'),
    escapeCsv(f.followUpType),
    escapeCsv(typeof f.score === 'number' ? `${f.score}/${f.maxScore || 20}` : '—'),
    escapeCsv(f.masteryLevel),
    escapeCsv(f.participationLevel || '—'),
    escapeCsv(f.homeworkCompletion || '—'),
    escapeCsv(f.parentNotified ? 'Oui' : 'Non'),
    escapeCsv(f.observations),
    escapeCsv(f.strengths || ''),
    escapeCsv(f.areasToImprove || ''),
    escapeCsv(f.actionPlan || ''),
    escapeCsv(f.agentName),
  ]);

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsv).join(';'), ...rows.map((r) => r.join(';'))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  link.href = url;
  link.download = `${filenamePrefix}_${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
