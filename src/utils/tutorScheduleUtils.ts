import { Tutor, TutoringSession } from '../types';

export const DAYS_OF_WEEK = [
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
  'Dimanche',
] as const;

export type WeekDay = (typeof DAYS_OF_WEEK)[number];

const DAY_INDEX_MAP: Record<string, number> = {
  lundi: 0,
  mardi: 1,
  mercredi: 2,
  jeudi: 3,
  vendredi: 4,
  samedi: 5,
  dimanche: 6,
};

export function getDayOrderIndex(day?: string): number {
  const key = (day || '').trim().toLowerCase();
  return DAY_INDEX_MAP[key] ?? 99;
}

/**
 * Convertit une heure "HH:MM" en minutes depuis minuit.
 */
export function parseTimeToMinutes(timeStr?: string): number {
  if (!timeStr) return 0;
  const match = timeStr.trim().match(/^(\d{1,2})[:h](\d{2})$/i);
  if (!match) return 0;
  const hours = Math.min(23, Math.max(0, Number(match[1])));
  const minutes = Math.min(59, Math.max(0, Number(match[2])));
  return hours * 60 + minutes;
}

/**
 * Ajoute un nombre de minutes à une heure "HH:MM" et retourne "HH:MM".
 */
export function addMinutesToTime(timeStr: string, minutesToAdd: number): string {
  const baseMinutes = parseTimeToMinutes(timeStr);
  const total = Math.min(23 * 60 + 59, Math.max(0, baseMinutes + minutesToAdd));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Calcule la durée en heures entre deux heures "HH:MM".
 */
export function calculateSlotDurationHours(startTime: string, endTime: string): number {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  if (endMin <= startMin) return 0;
  return Number(((endMin - startMin) / 60).toFixed(2));
}

/**
 * Trie les créneaux d'un emploi du temps du Lundi au Dimanche puis par heure de début.
 */
export function sortTutorSessions(sessions: TutoringSession[] = []): TutoringSession[] {
  return [...sessions].sort((a, b) => {
    const dayDiff = getDayOrderIndex(a.dayOfWeek) - getDayOrderIndex(b.dayOfWeek);
    if (dayDiff !== 0) return dayDiff;
    const startDiff = parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime);
    if (startDiff !== 0) return startDiff;
    return parseTimeToMinutes(a.endTime) - parseTimeToMinutes(b.endTime);
  });
}

/**
 * Détecte un éventuel chevauchement horaire sur le même jour pour un encadreur.
 * Ignore les séances au statut "Annulée".
 */
export function findScheduleOverlap(
  sessions: TutoringSession[],
  candidate: {
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    status?: TutoringSession['status'];
    specificDateISO?: string;
  },
  excludeSessionId?: string
): TutoringSession | null {
  if (candidate.status === 'Annulée') return null;

  const candDay = (candidate.dayOfWeek || '').trim().toLowerCase();
  const candStart = parseTimeToMinutes(candidate.startTime);
  const candEnd = parseTimeToMinutes(candidate.endTime);
  if (!candDay || candEnd <= candStart) return null;

  for (const s of sessions || []) {
    if (!s || s.id === excludeSessionId || s.status === 'Annulée') continue;
    if ((s.dayOfWeek || '').trim().toLowerCase() !== candDay) continue;
    if (candidate.specificDateISO && s.specificDateISO && candidate.specificDateISO !== s.specificDateISO) {
      continue;
    }

    const sStart = parseTimeToMinutes(s.startTime);
    const sEnd = parseTimeToMinutes(s.endTime);
    if (candStart < sEnd && candEnd > sStart) {
      return s;
    }
  }
  return null;
}

/**
 * Calcule les statistiques hebdomadaires de l'emploi du temps saisi pour un encadreur.
 */
export function calculateScheduledWeeklyStats(sessions: TutoringSession[] = []) {
  const activeSlots = (sessions || []).filter((s) => s && s.status !== 'Annulée');
  const totalHours = activeSlots.reduce((sum, s) => {
    const dur =
      typeof s.durationHours === 'number' && s.durationHours > 0
        ? s.durationHours
        : calculateSlotDurationHours(s.startTime, s.endTime);
    return sum + dur;
  }, 0);

  const activeDaysSet = new Set(
    activeSlots.map((s) => (s.dayOfWeek || '').trim()).filter(Boolean)
  );

  return {
    totalSlotsCount: (sessions || []).length,
    activeSlotsCount: activeSlots.length,
    totalHours: Number(totalHours.toFixed(2)),
    activeDaysCount: activeDaysSet.size,
  };
}

/**
 * Échappe proprement une valeur pour le format CSV.
 */
function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  return `"${raw.replace(/"/g, '""')}"`;
}

/**
 * Génère un nom de fichier unique CSV pour l'emploi du temps d'un encadreur.
 */
export function buildTutorTimetableCsvFileName(tutorName: string): string {
  const cleanName = (tutorName || 'encadreur')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);

  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const timePart = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(
    2,
    '0'
  )}${String(now.getSeconds()).padStart(2, '0')}`;

  return `cas_mani_emploi_du_temps_${cleanName}_${datePart}_${timePart}.csv`;
}

/**
 * Télécharge l'emploi du temps hebdomadaire d'un encadreur au format CSV (UTF-8 avec BOM pour Excel).
 */
export function downloadTutorTimetableCSV(tutor: Tutor): void {
  const sortedSessions = sortTutorSessions(tutor.sessions || []);

  const headers = [
    'Encadreur',
    'Matricule',
    'Téléphone',
    'Jour',
    'Heure Début',
    'Heure Fin',
    'Durée (h)',
    'Élève / Groupe',
    'Type',
    'Niveau',
    'Matière',
    'Lieu / Modalité',
    'Statut',
    'Notes / Observations',
  ];

  const rows = sortedSessions.map((slot) => {
    const duration =
      typeof slot.durationHours === 'number' && slot.durationHours > 0
        ? slot.durationHours
        : calculateSlotDurationHours(slot.startTime, slot.endTime);

    const isGroup = Boolean(slot.groupId || slot.groupName);
    const targetName = slot.groupName || slot.studentName || 'Non spécifié';

    return [
      tutor.fullName,
      tutor.matricule,
      tutor.phone || '-',
      slot.dayOfWeek || 'Non défini',
      slot.startTime || '-',
      slot.endTime || '-',
      duration.toFixed(2).replace('.', ','),
      targetName,
      isGroup ? 'Groupe collectif' : 'Encadrement individuel',
      slot.studentLevel || '-',
      slot.subject || '-',
      slot.location || 'Centre CAS-MANI',
      slot.status || 'Planifiée',
      slot.notes || '',
    ].map(escapeCsvCell);
  });

  // Utilisation du point-virgule comme séparateur standard Excel francophone
  const csvLines = [headers.map(escapeCsvCell).join(';'), ...rows.map((r) => r.join(';'))];
  const csvContent = '\uFEFF' + csvLines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', buildTutorTimetableCsvFileName(tutor.fullName));
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
