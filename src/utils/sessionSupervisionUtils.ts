import { SessionSupervision, Tutor, TutoringSession } from '../types';
import { formatISODateToFrench } from './dateUtils';
import { calculateSlotDurationHours, parseTimeToMinutes } from './tutorScheduleUtils';

export const WEEKDAYS_BY_JS_DAY = [
  'Dimanche',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
] as const;

export function formatLocalDateToISO(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO(): string {
  return formatLocalDateToISO(new Date());
}

export function parseISODateLocal(dateISO: string): Date {
  const match = (dateISO || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function shiftISODate(dateISO: string, deltaDays: number): string {
  const d = parseISODateLocal(dateISO);
  d.setDate(d.getDate() + deltaDays);
  return formatLocalDateToISO(d);
}

export function getFrenchDayFromISO(dateISO: string): string {
  const d = parseISODateLocal(dateISO);
  return WEEKDAYS_BY_JS_DAY[d.getDay()] || 'Lundi';
}

export function getMondayOfWeekISO(dateISO: string): string {
  const d = parseISODateLocal(dateISO);
  const jsDay = d.getDay(); // 0 = Dimanche, 1 = Lundi, ...
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + diffToMonday);
  return formatLocalDateToISO(d);
}

export function getWeekDatesISO(dateISO: string): Array<{
  dateISO: string;
  dateFr: string;
  dayOfWeek: string;
}> {
  const mondayISO = getMondayOfWeekISO(dateISO);
  const result: Array<{ dateISO: string; dateFr: string; dayOfWeek: string }> = [];
  for (let i = 0; i < 7; i++) {
    const iso = shiftISODate(mondayISO, i);
    result.push({
      dateISO: iso,
      dateFr: formatISODateToFrench(iso),
      dayOfWeek: getFrenchDayFromISO(iso),
    });
  }
  return result;
}

export function buildSessionSupervisionId(
  dateISO: string,
  tutorId: string,
  sessionSlotId: string
): string {
  const clean = (val: string) => (val || 'x').replace(/[^a-zA-Z0-9_-]/g, '_');
  const raw = `sup-${clean(dateISO)}-${clean(tutorId)}-${clean(sessionSlotId)}`;
  if (raw.length <= 128) return raw;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return `${raw.slice(0, 115)}-${hash.toString(36)}`;
}

export interface ScheduledCourseOccurrence {
  supervisionId: string;
  dateISO: string;
  dateFr: string;
  dayOfWeek: string;
  tutor: Tutor;
  slot: TutoringSession;
  durationHours: number;
  supervision?: SessionSupervision;
}

export function getScheduledOccurrencesForDate(
  tutors: Tutor[],
  dateISO: string,
  supervisions: SessionSupervision[]
): ScheduledCourseOccurrence[] {
  const dayOfWeek = getFrenchDayFromISO(dateISO);
  const dateFr = formatISODateToFrench(dateISO);
  const targetDayLower = dayOfWeek.toLowerCase();

  const supervisionById = new Map<string, SessionSupervision>();
  const supervisionByComposite = new Map<string, SessionSupervision>();

  for (const sup of supervisions || []) {
    if (!sup) continue;
    supervisionById.set(sup.id, sup);
    supervisionByComposite.set(`${sup.dateISO}__${sup.tutorId}__${sup.sessionSlotId}`, sup);
  }

  const occurrences: ScheduledCourseOccurrence[] = [];

  for (const tutor of tutors || []) {
    if (!tutor || !Array.isArray(tutor.sessions)) continue;
    for (const slot of tutor.sessions) {
      if (!slot || slot.status === 'Annulée') continue;
      if (slot.specificDateISO) {
        if (slot.specificDateISO !== dateISO) continue;
      } else if ((slot.dayOfWeek || '').trim().toLowerCase() !== targetDayLower) {
        continue;
      }

      const supervisionId = buildSessionSupervisionId(dateISO, tutor.id, slot.id);
      const supervision =
        supervisionById.get(supervisionId) ||
        supervisionByComposite.get(`${dateISO}__${tutor.id}__${slot.id}`);

      const durationHours =
        typeof slot.durationHours === 'number' && slot.durationHours > 0
          ? slot.durationHours
          : calculateSlotDurationHours(slot.startTime, slot.endTime) || 1.5;

      occurrences.push({
        supervisionId,
        dateISO,
        dateFr,
        dayOfWeek,
        tutor,
        slot,
        durationHours,
        supervision,
      });
    }
  }

  return occurrences.sort((a, b) => {
    const startDiff = parseTimeToMinutes(a.slot.startTime) - parseTimeToMinutes(b.slot.startTime);
    if (startDiff !== 0) return startDiff;
    const endDiff = parseTimeToMinutes(a.slot.endTime) - parseTimeToMinutes(b.slot.endTime);
    if (endDiff !== 0) return endDiff;
    return (a.tutor.fullName || '').localeCompare(b.tutor.fullName || '');
  });
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  return `"${raw.replace(/"/g, '""')}"`;
}

export function downloadSupervisionCSV(
  occurrences: ScheduledCourseOccurrence[],
  periodLabel: string
): void {
  const headers = [
    'Date',
    'Jour',
    'Horaire',
    'Durée (h)',
    'Encadreur',
    'Matricule',
    'Élève / Groupe',
    'Niveau',
    'Matière',
    'Lieu',
    'Statut Contrôle',
    'Statut Rattrapage',
    'Date Rattrapage',
    'Motif / Observations',
    'Contrôlé par',
    'Horodatage Contrôle',
  ];

  const rows = occurrences.map((occ) => {
    const sup = occ.supervision;
    const statusLabel = sup ? sup.supervisionStatus : 'Non contrôlé';
    const catchUpStatus =
      sup?.supervisionStatus === 'À rattraper' ? sup.catchUpStatus || 'En attente' : '—';
    const catchUpDate = sup?.catchUpDate ? formatISODateToFrench(sup.catchUpDate) : '—';

    return [
      occ.dateFr,
      occ.dayOfWeek,
      `${occ.slot.startTime} - ${occ.slot.endTime}`,
      occ.durationHours.toFixed(2).replace('.', ','),
      occ.tutor.fullName,
      occ.tutor.matricule || '-',
      occ.slot.groupName || occ.slot.studentName,
      occ.slot.studentLevel || '-',
      occ.slot.subject,
      occ.slot.location || 'Centre',
      statusLabel,
      catchUpStatus,
      catchUpDate,
      sup?.reason || '',
      sup ? `${sup.agentName} (${sup.agentRole})` : '—',
      sup?.supervisedAt || '—',
    ].map(escapeCsvCell);
  });

  const csvLines = [headers.map(escapeCsvCell).join(';'), ...rows.map((r) => r.join(';'))];
  const csvContent = '\uFEFF' + csvLines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const cleanLabel = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase();
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `cab_appuis_supervision_${cleanLabel}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadCatchUpsCSV(records: SessionSupervision[]): void {
  const headers = [
    'Date Séance Prévue',
    'Jour',
    'Horaire',
    'Durée (h)',
    'Encadreur',
    'Élève / Groupe',
    'Niveau',
    'Matière',
    'Statut',
    'État Rattrapage',
    'Date Rattrapage',
    'Motif / Observations',
    'Note Rattrapage',
    'Supervisé par',
  ];

  const rows = records.map((r) =>
    [
      r.dateFr,
      r.dayOfWeek,
      `${r.startTime} - ${r.endTime}`,
      (r.durationHours || 1.5).toFixed(2).replace('.', ','),
      r.tutorName,
      r.groupName || r.studentName,
      r.studentLevel || '-',
      r.subject,
      r.supervisionStatus,
      r.catchUpStatus || 'En attente',
      r.catchUpDate ? formatISODateToFrench(r.catchUpDate) : '—',
      r.reason || '',
      r.catchUpNotes || '',
      `${r.agentName} (${r.agentRole})`,
    ].map(escapeCsvCell)
  );

  const csvLines = [headers.map(escapeCsvCell).join(';'), ...rows.map((r) => r.join(';'))];
  const csvContent = '\uFEFF' + csvLines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `cab_appuis_seances_a_rattraper_${getTodayISO()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
