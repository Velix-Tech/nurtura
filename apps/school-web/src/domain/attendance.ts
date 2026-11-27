import type { AttendanceEntry, AttendanceStatus, AttendanceTimes, SectionName } from '../data/types';

export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  excused: 'Excused',
};

export interface AttendanceSummary {
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  /** Present + late, as a share of entries (0–1). Excused counts as not attending. */
  attendanceRate: number;
}

export function summarise(entries: AttendanceEntry[]): AttendanceSummary {
  const summary = { total: entries.length, present: 0, late: 0, absent: 0, excused: 0 };
  for (const entry of entries) summary[entry.status] += 1;
  return { ...summary, attendanceRate: summary.total === 0 ? 0 : (summary.present + summary.late) / summary.total };
}

/** A correction must change the value and give a reason (PRD §4.5: original, actor, time and reason preserved). */
export function validateCorrection(previous: AttendanceStatus, next: AttendanceStatus, reason: string): string | null {
  if (previous === next) return 'Choose a different status to correct this entry.';
  if (reason.trim().length < 8) return 'Give a reason of at least 8 characters.';
  return null;
}

export const DEFAULT_ATTENDANCE_TIMES = { rollCallAt: '07:45', lateAfter: '08:00' };

/** The times that apply to a class: its section's own times, else the campus default, else the school default. */
export function timesFor(list: AttendanceTimes[], campusId: string, section: SectionName): { rollCallAt: string; lateAfter: string } {
  const hit = list.find((attendanceTimes) => attendanceTimes.campusId === campusId && attendanceTimes.section === section) ?? list.find((attendanceTimes) => attendanceTimes.campusId === campusId && attendanceTimes.section === 'all');
  return hit ? { rollCallAt: hit.rollCallAt, lateAfter: hit.lateAfter } : DEFAULT_ATTENDANCE_TIMES;
}

/** Arriving after the late time (strictly later, same day) counts as late. "HH:MM" strings compare in order. */
export const statusForArrival = (arrivedAt: string, lateAfter: string): Extract<AttendanceStatus, 'present' | 'late'> => (arrivedAt > lateAfter ? 'late' : 'present');

const HOURS_MINUTES = /^([01]\d|2[0-3]):[0-5]\d$/;
export function validateTimes(times: Pick<AttendanceTimes, 'rollCallAt' | 'lateAfter'>): string | null {
  if (!HOURS_MINUTES.test(times.rollCallAt) || !HOURS_MINUTES.test(times.lateAfter)) return 'Use 24-hour times such as 07:45.';
  if (times.lateAfter < times.rollCallAt) return 'The late time cannot be before roll call.';
  return null;
}

export const formatRate = (rate: number): string => `${Math.round(rate * 1000) / 10}%`;
