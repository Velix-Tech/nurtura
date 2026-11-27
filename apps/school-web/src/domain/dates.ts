/** Fixed demo "today" so synthetic data stays internally consistent (PRD §10.2). */
export const DEMO_TODAY = '2026-11-25';

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const isWeekend = (isoDate: string): boolean => {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
};

/** The `count` school days (Mon–Fri) strictly before `isoDate`, oldest first. */
export function previousSchoolDays(isoDate: string, count: number): string[] {
  const days: string[] = [];
  let date = isoDate;
  while (days.length < count) {
    date = addDays(date, -1);
    if (!isWeekend(date)) days.unshift(date);
  }
  return days;
}

/** The next `count` school days (Mon–Fri) after `isoDate`, soonest first. */
export function nextSchoolDays(isoDate: string, count: number): string[] {
  const days: string[] = [];
  let date = isoDate;
  while (days.length < count) {
    date = addDays(date, 1);
    if (!isWeekend(date)) days.push(date);
  }
  return days;
}

export function formatDate(isoDate: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  return new Date(`${isoDate.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-NG', { ...options, timeZone: 'Africa/Lagos' });
}

export function formatTime(isoDateTime: string): string {
  return new Date(isoDateTime).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });
}

export function weekdayName(isoDate: string): string {
  return formatDate(isoDate, { weekday: 'long' });
}

/** Whole years between dateOfBirth and onDate (calendar-correct, including 29 February). */
export function ageOn(dateOfBirth: string, onDate: string): number {
  const [birthYear, birthMonth, birthDay] = dateOfBirth.split('-').map(Number) as [number, number, number];
  const [year, month, day] = onDate.split('-').map(Number) as [number, number, number];
  return year - birthYear - (month < birthMonth || (month === birthMonth && day < birthDay) ? 1 : 0);
}
