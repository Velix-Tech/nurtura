import type { AcademicSession, ClassGroup, Term } from '../data/types';
import { LEVEL_LADDER } from './curriculum';

// Nigerian school calendar (PRD §4.2): one session per school year, starting in September, split into
// First, Second and Third Term. At the end of Third Term successful students are promoted to the next
// class, and the new session starts in September. Dates and the class ladder are school-configurable.

const day = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`) / 86_400_000;
const within = (isoDate: string, range: { startsOn: string; endsOn: string }) => isoDate >= range.startsOn && isoDate <= range.endsOn;

export type CalendarPosition =
  | { kind: 'in_term'; term: Term; week: number; weeks: number; daysLeft: number }
  | { kind: 'mid_term_break'; term: Term; resumesOn: string }
  | { kind: 'holiday'; after: Term | null; next: Term | null; nextStartsOn: string };

/** Where a date falls in the session: in term (with week number), mid-term break, or holiday. */
export function positionIn(session: AcademicSession, isoDate: string): CalendarPosition {
  for (const term of session.terms) {
    if (within(isoDate, term.midTermBreak)) return { kind: 'mid_term_break', term, resumesOn: nextDay(term.midTermBreak.endsOn) };
    if (within(isoDate, term)) {
      return {
        kind: 'in_term',
        term,
        week: Math.floor((day(isoDate) - day(term.startsOn)) / 7) + 1,
        weeks: Math.ceil((day(term.endsOn) - day(term.startsOn) + 1) / 7),
        daysLeft: day(term.endsOn) - day(isoDate),
      };
    }
  }
  const after = [...session.terms].reverse().find((term) => term.endsOn < isoDate) ?? null;
  const next = session.terms.find((term) => term.startsOn > isoDate) ?? null;
  return { kind: 'holiday', after, next, nextStartsOn: next?.startsOn ?? session.nextSessionStartsOn };
}

function nextDay(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** A school day is a weekday inside a term and outside its mid-term break. (Public holidays: school-configured, later.) */
export function isSchoolDay(session: AcademicSession, isoDate: string): boolean {
  const dayOfWeek = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) return false;
  return session.terms.some((term) => within(isoDate, term) && !within(isoDate, term.midTermBreak));
}

/** School days between two dates, inclusive (for leave lengths and similar). */
export function countSchoolDays(from: string, to: string, isSchool: (isoDate: string) => boolean): number {
  let count = 0;
  for (let date = new Date(`${from}T00:00:00Z`); date.toISOString().slice(0, 10) <= to; date.setUTCDate(date.getUTCDate() + 1)) if (isSchool(date.toISOString().slice(0, 10))) count += 1;
  return count;
}

/** The term containing a date (including its mid-term break), if any. */
export const termOn = (session: AcademicSession, isoDate: string): Term | undefined => session.terms.find((term) => within(isoDate, term));

/** "First Term 2026/2027", or the most recent term during holidays. */
export function termLabel(session: AcademicSession, isoDate: string): string {
  const calendarPosition = positionIn(session, isoDate);
  const term = calendarPosition.kind === 'holiday' ? (calendarPosition.after ?? session.terms[0]) : calendarPosition.term;
  return `${term.name} ${session.name}`;
}

/** The session after "2026/2027" is "2027/2028". */
export function nextSessionName(name: string): string {
  const [startYear, endYear] = name.split('/').map(Number) as [number, number];
  return `${startYear + 1}/${endYear + 1}`;
}

export { LEVEL_LADDER };

/** The level a successful student moves to, or null when they graduate. */
export function nextLevel(level: string): string | null {
  const ladderIndex = LEVEL_LADDER.indexOf(level as (typeof LEVEL_LADDER)[number]);
  if (ladderIndex < 0) throw new Error(`Unknown level ${level}: add it to the school's class ladder`);
  return LEVEL_LADDER[ladderIndex + 1] ?? null;
}

/** "JSS 1" + "A" → "JSS 1A"; "Creche" + "A" → "Creche A". */
export const classLabel = (level: string, arm: string): string => (/\d$/.test(level) ? `${level}${arm}` : `${level} ${arm}`);

export interface PromotionStep {
  from: ClassGroup;
  /** e.g. "Nursery 2A"; null = graduates. */
  to: string | null;
  note?: string;
}

/** Proposed promotion for a class, keeping its arm. Students who are not promoted repeat (school decision). */
export function promotionFor(classGroup: ClassGroup): PromotionStep {
  const next = nextLevel(classGroup.level);
  if (!next) return { from: classGroup, to: null, note: 'Graduates after the final examinations (WAEC/NECO)' };
  const note = classGroup.level === 'Primary 6' ? 'Moves to secondary school, usually after Common Entrance' : undefined;
  return { from: classGroup, to: classLabel(next, classGroup.arm), note };
}
