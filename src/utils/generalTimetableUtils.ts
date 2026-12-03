import { Formation, SessionSupervision, Tutor } from '../types';
import { formatISODateToFrench, formatSessionHours } from './dateUtils';
import {
  ScheduledCourseOccurrence,
  getScheduledOccurrencesForDate,
  getTodayISO,
  getWeekDatesISO,
  parseISODateLocal,
} from './sessionSupervisionUtils';
import { parseTimeToMinutes } from './tutorScheduleUtils';

export function getISOWeekNumber(dateISO: string): number {
  const d = parseISODateLocal(dateISO);
  const utcDate = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  return Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export interface GeneralTimetableSlot {
  occurrence: ScheduledCourseOccurrence;
  isGroup: boolean;
  isSpecificDate: boolean;
  targetName: string;
  startMinutes: number;
  endMinutes: number;
  hasTutorConflict: boolean;
}

export interface GeneralTimetableDay {
  dateISO: string;
  dateFr: string;
  dayOfWeek: string;
  isToday: boolean;
  slots: GeneralTimetableSlot[];
  totalHours: number;
}

export interface GeneralWeeklyTimetableSummary {
  isoWeek: number;
  weekStartISO: string;
  weekEndISO: string;
  weekStartFr: string;
  weekEndFr: string;
  days: GeneralTimetableDay[];
  allSlots: GeneralTimetableSlot[];
  totalSessions: number;
  totalHours: number;
  activeTutorsCount: number;
  distinctTargetsCount: number;
  groupSessionsCount: number;
  individualSessionsCount: number;
  specificSessionsCount: number;
  doneCount: number;
  toCatchUpCount: number;
  uncheckedCount: number;
  conflictsCount: number;
  catchUpEventsInWeek: SessionSupervision[];
}

export function buildGeneralWeeklyTimetable(params: {
  tutors: Tutor[];
  sessionSupervisions: SessionSupervision[];
  selectedDateISO: string;
}): GeneralWeeklyTimetableSummary {
  const { tutors, sessionSupervisions, selectedDateISO } = params;
  const safeTutors = tutors || [];
  const safeSupervisions = sessionSupervisions || [];
  const todayISO = getTodayISO();

  const weekDates = getWeekDatesISO(selectedDateISO);
  const weekStartISO = weekDates[0]?.dateISO || selectedDateISO;
  const weekEndISO = weekDates[6]?.dateISO || selectedDateISO;
  const weekStartFr = weekDates[0]?.dateFr || formatISODateToFrench(weekStartISO);
  const weekEndFr = weekDates[6]?.dateFr || formatISODateToFrench(weekEndISO);
  const isoWeek = getISOWeekNumber(weekStartISO);

  const days: GeneralTimetableDay[] = weekDates.map((dayInfo) => {
    const rawOccurrences = getScheduledOccurrencesForDate(
      safeTutors,
      dayInfo.dateISO,
      safeSupervisions
    );

    const mappedSlots: GeneralTimetableSlot[] = rawOccurrences.map((occ) => {
      const startMinutes = parseTimeToMinutes(occ.slot.startTime);
      const rawEnd = parseTimeToMinutes(occ.slot.endTime);
      const endMinutes = rawEnd > startMinutes ? rawEnd : startMinutes + Math.round(occ.durationHours * 60);
      return {
        occurrence: occ,
        isGroup: Boolean(occ.slot.groupId || occ.slot.groupName),
        isSpecificDate: Boolean(occ.slot.specificDateISO),
        targetName: occ.slot.groupName || occ.slot.studentName || 'Élève',
        startMinutes,
        endMinutes,
        hasTutorConflict: false,
      };
    });

    // Detect same-tutor overlapping time slots on the same day
    for (let i = 0; i < mappedSlots.length; i++) {
      for (let j = i + 1; j < mappedSlots.length; j++) {
        const a = mappedSlots[i];
        const b = mappedSlots[j];
        if (a.occurrence.tutor.id !== b.occurrence.tutor.id) continue;
        if (a.startMinutes < b.endMinutes && a.endMinutes > b.startMinutes) {
          a.hasTutorConflict = true;
          b.hasTutorConflict = true;
        }
      }
    }

    const totalHours = Number(
      mappedSlots.reduce((sum, s) => sum + (s.occurrence.durationHours || 0), 0).toFixed(2)
    );

    return {
      dateISO: dayInfo.dateISO,
      dateFr: dayInfo.dateFr,
      dayOfWeek: dayInfo.dayOfWeek,
      isToday: dayInfo.dateISO === todayISO,
      slots: mappedSlots,
      totalHours,
    };
  });

  const allSlots = days.flatMap((d) => d.slots);
  const totalSessions = allSlots.length;
  const totalHours = Number(
    allSlots.reduce((sum, s) => sum + (s.occurrence.durationHours || 0), 0).toFixed(2)
  );

  const tutorIds = new Set(allSlots.map((s) => s.occurrence.tutor.id));
  const targetKeys = new Set(
    allSlots.map((s) =>
      s.isGroup
        ? `G:${s.occurrence.slot.groupId || s.targetName}`
        : `S:${s.occurrence.slot.studentId || s.targetName}`
    )
  );

  const groupSessionsCount = allSlots.filter((s) => s.isGroup).length;
  const individualSessionsCount = totalSessions - groupSessionsCount;
  const specificSessionsCount = allSlots.filter((s) => s.isSpecificDate).length;

  let doneCount = 0;
  let toCatchUpCount = 0;
  let uncheckedCount = 0;
  let conflictsCount = 0;

  for (const s of allSlots) {
    const sup = s.occurrence.supervision;
    if (sup?.supervisionStatus === 'Fait') doneCount++;
    else if (sup?.supervisionStatus === 'À rattraper') toCatchUpCount++;
    else uncheckedCount++;

    if (s.hasTutorConflict) conflictsCount++;
  }

  const catchUpEventsInWeek = safeSupervisions.filter((sup) => {
    if (!sup || sup.supervisionStatus !== 'À rattraper') return false;
    const targetDate = sup.catchUpDate || '';
    if (!targetDate) return false;
    return targetDate >= weekStartISO && targetDate <= weekEndISO;
  });

  return {
    isoWeek,
    weekStartISO,
    weekEndISO,
    weekStartFr,
    weekEndFr,
    days,
    allSlots,
    totalSessions,
    totalHours,
    activeTutorsCount: tutorIds.size,
    distinctTargetsCount: targetKeys.size,
    groupSessionsCount,
    individualSessionsCount,
    specificSessionsCount,
    doneCount,
    toCatchUpCount,
    uncheckedCount,
    conflictsCount,
    catchUpEventsInWeek,
  };
}

export function getOverlappingFormationsForWeek(
  formations: Formation[],
  weekStartISO: string,
  weekEndISO: string
): Formation[] {
  return (formations || [])
    .filter((f) => {
      if (!f || f.status === 'Annulée') return false;
      const start = f.startDate || '';
      const end = f.endDate || start;
      if (!start) return false;
      return start <= weekEndISO && end >= weekStartISO;
    })
    .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
}

export function buildHourlyTimeRows(
  slots: GeneralTimetableSlot[]
): Array<{ hour: number; label: string }> {
  let minHour = 8;
  let maxHour = 20;

  for (const s of slots) {
    const sh = Math.floor(s.startMinutes / 60);
    const eh = Math.ceil(s.endMinutes / 60);
    if (sh >= 0 && sh < minHour) minHour = sh;
    if (eh <= 23 && eh > maxHour) maxHour = eh;
  }

  const rows: Array<{ hour: number; label: string }> = [];
  for (let h = minHour; h <= maxHour; h++) {
    rows.push({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
    });
  }
  return rows;
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  return `"${raw.replace(/"/g, '""')}"`;
}

export function downloadGeneralWeeklyTimetableCSV(
  days: GeneralTimetableDay[],
  isoWeek: number,
  weekStartISO: string
): void {
  const headers = [
    'Semaine',
    'Jour',
    'Date',
    'Horaire Début',
    'Horaire Fin',
    'Durée',
    'Matière',
    'Élève / Groupe',
    'Type',
    'Niveau',
    'Encadreur',
    'Matricule Encadreur',
    'Lieu / Modalité',
    'Fréquence',
    'Statut Contrôle Semaine',
    'Notes',
  ];

  const rows = days.flatMap((day) =>
    day.slots.map((item) => {
      const { occurrence, isGroup, isSpecificDate, targetName } = item;
      const sup = occurrence.supervision;
      const statusLabel = sup
        ? sup.supervisionStatus === 'À rattraper' && sup.catchUpStatus === 'Rattrapé'
          ? 'Rattrapé'
          : sup.supervisionStatus
        : 'Planifiée';

      return [
        `Semaine ${isoWeek}`,
        day.dayOfWeek,
        day.dateFr,
        occurrence.slot.startTime,
        occurrence.slot.endTime,
        formatSessionHours(occurrence.durationHours),
        occurrence.slot.subject,
        targetName,
        isGroup ? 'Groupe collectif' : 'Individuel',
        occurrence.slot.studentLevel || '-',
        occurrence.tutor.fullName,
        occurrence.tutor.matricule || '-',
        occurrence.slot.location || 'Centre CAS-MANI',
        isSpecificDate ? 'Ponctuelle (cette semaine)' : 'Récurrente (hebdo)',
        statusLabel,
        occurrence.slot.notes || '',
      ].map(escapeCsvCell);
    })
  );

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `cab_appuis_emploi_du_temps_general_s${String(isoWeek).padStart(2, '0')}_${weekStartISO}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
