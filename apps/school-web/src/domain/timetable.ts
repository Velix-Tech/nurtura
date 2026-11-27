import type { SectionName, TeachingAssignment, TimetableSlot } from '../data/types';

// Weekly timetable (PRD §3.1, blueprint 03 `timetable_period` / `timetable_slot`). One school-wide day
// structure: eight 40-minute lessons with a short break and lunch, Monday to Friday.

export type DayPart = { kind: 'lesson'; period: number; startsAt: string; endsAt: string } | { kind: 'break'; label: string; startsAt: string; endsAt: string };

export const SCHOOL_DAY: DayPart[] = [
  { kind: 'lesson', period: 1, startsAt: '08:00', endsAt: '08:40' },
  { kind: 'lesson', period: 2, startsAt: '08:40', endsAt: '09:20' },
  { kind: 'lesson', period: 3, startsAt: '09:20', endsAt: '10:00' },
  { kind: 'break', label: 'Short break', startsAt: '10:00', endsAt: '10:20' },
  { kind: 'lesson', period: 4, startsAt: '10:20', endsAt: '11:00' },
  { kind: 'lesson', period: 5, startsAt: '11:00', endsAt: '11:40' },
  { kind: 'lesson', period: 6, startsAt: '11:40', endsAt: '12:20' },
  { kind: 'break', label: 'Lunch', startsAt: '12:20', endsAt: '13:00' },
  { kind: 'lesson', period: 7, startsAt: '13:00', endsAt: '13:40' },
  { kind: 'lesson', period: 8, startsAt: '13:40', endsAt: '14:20' },
];
export const PERIODS_PER_DAY = 8;
export const SCHOOL_DAYS = [1, 2, 3, 4, 5] as const;
export const WEEKLY_PERIODS = PERIODS_PER_DAY * SCHOOL_DAYS.length;

/** Default lessons per week for each subject: English and Mathematics five each, the rest shared out. */
export function weeklyPeriods(subjects: string[]): Record<string, number> {
  const core: string[] = subjects.filter((subject) => subject === 'English Language' || subject === 'Mathematics');
  const others = subjects.filter((subject) => !core.includes(subject));
  const out: Record<string, number> = Object.fromEntries(core.map((subject) => [subject, 5]));
  const rest = WEEKLY_PERIODS - core.length * 5;
  others.forEach((other, index) => (out[other] = Math.floor(rest / others.length) + (index < rest % others.length ? 1 : 0)));
  return out;
}

/** The school's rules for generating a timetable. */
export interface TimetableRules {
  /** Most lessons of one subject a class has in a day. */
  maxPerDay: number;
  /** Lessons a week per subject, by section; subjects not listed keep the default share. */
  weekly: Partial<Record<SectionName, Record<string, number>>>;
  /** Days (1 = Monday … 5 = Friday) a teacher is not in school, e.g. part-time staff. */
  unavailable: Record<string, number[]>;
}

export const DEFAULT_TIMETABLE_RULES: TimetableRules = { maxPerDay: 2, weekly: {}, unavailable: {} };

/** Lessons a week for each of a class's subjects: the school's numbers where set, else the default share. */
export function lessonsFor(classGroup: { subjects: string[]; section: string }, rules: TimetableRules): Record<string, number> {
  const base = weeklyPeriods(classGroup.subjects);
  const own = rules.weekly[classGroup.section as SectionName] ?? {};
  return Object.fromEntries(classGroup.subjects.map((subject) => [subject, own[subject] ?? base[subject] ?? 0]));
}

/** Why these rules cannot work, or null. */
export function validateRules(classes: { displayName: string; subjects: string[]; section: string }[], rules: TimetableRules): string | null {
  if (!Number.isInteger(rules.maxPerDay) || rules.maxPerDay < 1 || rules.maxPerDay > 4) return 'Lessons of one subject a day must be between 1 and 4.';
  for (const [section, subjects] of Object.entries(rules.weekly)) {
    for (const [subject, lessonsPerWeek] of Object.entries(subjects ?? {})) {
      if (!Number.isInteger(lessonsPerWeek) || lessonsPerWeek < 0 || lessonsPerWeek > 10) return `${section}, ${subject}: lessons a week must be a whole number from 0 to 10.`;
      if (lessonsPerWeek > rules.maxPerDay * SCHOOL_DAYS.length) return `${section}, ${subject}: ${lessonsPerWeek} lessons a week cannot fit with at most ${rules.maxPerDay} a day.`;
    }
  }
  for (const classGroup of classes) {
    const total = Object.values(lessonsFor(classGroup, rules)).reduce((runningTotal, lessonCount) => runningTotal + lessonCount, 0);
    if (total > WEEKLY_PERIODS) return `${classGroup.displayName} would need ${total} lessons, but the week has ${WEEKLY_PERIODS}.`;
  }
  for (const [staffId, days] of Object.entries(rules.unavailable)) {
    if (days.some((day) => !SCHOOL_DAYS.includes(day as (typeof SCHOOL_DAYS)[number]))) return `Unknown day for teacher ${staffId}.`;
  }
  return null;
}

/** The teacher of a subject in a class, from teaching assignments. */
export const teacherFor = (teaching: TeachingAssignment[], classGroupId: string, subject: string) =>
  teaching.find((teachingAssignment) => teachingAssignment.classGroupId === classGroupId && teachingAssignment.subject === subject)?.staffId ?? null;

/**
 * Slot already used by this teacher at that time in another class: a clash. A teacher who handles two
 * classes together (a combined class) may teach the same subject to both at once: `joint` says which
 * pairs of classes are combined.
 */
export const clashFor = (slots: TimetableSlot[], proposedSlot: Pick<TimetableSlot, 'classGroupId' | 'day' | 'period' | 'staffId' | 'subject'>, joint: (firstClassId: string, secondClassId: string) => boolean = () => false) =>
  proposedSlot.staffId
    ? slots.find((slot) => slot.staffId === proposedSlot.staffId && slot.day === proposedSlot.day && slot.period === proposedSlot.period && slot.classGroupId !== proposedSlot.classGroupId && !(slot.subject === proposedSlot.subject && joint(slot.classGroupId, proposedSlot.classGroupId))) ?? null
    : null;

/** Classes taught together: same lead class teacher outside secondary, e.g. one teacher for Primary 1A and 2A. */
export function combinedClasses(classes: { id: string; section: string; classTeacherId: string }[]): (firstClassId: string, secondClassId: string) => boolean {
  const lead = new Map(classes.filter((classGroup) => classGroup.classTeacherId && classGroup.section !== 'Junior Secondary' && classGroup.section !== 'Senior Secondary').map((classGroup) => [classGroup.id, classGroup.classTeacherId]));
  return (firstClassId, secondClassId) => !!lead.get(firstClassId) && lead.get(firstClassId) === lead.get(secondClassId);
}

/**
 * Builds a clash-free week for the given classes: busiest teachers are placed first, and a subject is
 * spread across the week before it doubles up on a day. Returns the slots and anything it could not place.
 *
 * With `rules`, the school's numbers apply and the per-day limit and teachers' days off are never broken
 * (lessons that cannot fit are reported instead). Without rules (the demo seed), the default share is used
 * and the per-day limit relaxes only when the week is otherwise full. `fixed` are lessons in classes not
 * being regenerated: their teachers are already busy at those times.
 */
export function generateTimetable(all: { id: string; subjects: string[]; section: string; classTeacherId: string }[], teaching: TeachingAssignment[], rules?: TimetableRules, fixed: TimetableSlot[] = []) {
  const timetableRules = rules ?? DEFAULT_TIMETABLE_RULES;
  const dailyCaps = rules ? [...new Set([Math.min(2, timetableRules.maxPerDay), timetableRules.maxPerDay])] : [2, 3, 8];
  const away = (staffId: string | null, day: number) => !!staffId && !!timetableRules.unavailable[staffId]?.includes(day);
  // A combined class follows the timetable of the first class in its group.
  const joint = combinedClasses(all);
  const leaderOf = new Map(all.map((classGroup) => [classGroup.id, all.find((otherClass) => joint(otherClass.id, classGroup.id) && otherClass.subjects.join() === classGroup.subjects.join())?.id ?? classGroup.id]));
  const classes = all.filter((classGroup) => leaderOf.get(classGroup.id) === classGroup.id);
  const lessons = classes.flatMap((classGroup) => Object.entries(rules ? lessonsFor(classGroup, timetableRules) : weeklyPeriods(classGroup.subjects)).flatMap(([subject, lessonsPerWeek]) => Array.from({ length: lessonsPerWeek }, () => ({ classGroupId: classGroup.id, subject, staffId: teacherFor(teaching, classGroup.id, subject) }))));
  const load = new Map<string, number>();
  for (const lesson of lessons) if (lesson.staffId) load.set(lesson.staffId, (load.get(lesson.staffId) ?? 0) + 1);
  lessons.sort((first, second) => (load.get(second.staffId ?? '') ?? 0) - (load.get(first.staffId ?? '') ?? 0) || first.classGroupId.localeCompare(second.classGroupId) || first.subject.localeCompare(second.subject));
  const slots: TimetableSlot[] = [];
  const classBusy = new Set<string>(), staffBusy = new Set<string>(fixed.filter((timetableSlot) => timetableSlot.staffId).map((timetableSlot) => `${timetableSlot.staffId}|${timetableSlot.day}|${timetableSlot.period}`));
  const unplaced: typeof lessons = [];
  for (const lesson of lessons) {
    const perDay = (day: number) => slots.filter((slot) => slot.classGroupId === lesson.classGroupId && slot.subject === lesson.subject && slot.day === day).length;
    const days = [...SCHOOL_DAYS].sort((first, second) => perDay(first) - perDay(second) || first - second);
    let placed = false;
    // Prefer at most two of a subject a day; relax only when the week is otherwise full.
    for (const [dailyCap, day] of dailyCaps.flatMap((capOption) => days.map((weekday) => [capOption, weekday] as const))) {
      if (perDay(day) >= dailyCap || away(lesson.staffId, day)) continue;
      // Rotate the starting period by class so the same subject is not first lesson everywhere.
      const offset = [...lesson.classGroupId].reduce((total, character) => total + character.charCodeAt(0), 0) + day;
      for (let index = 0; index < PERIODS_PER_DAY && !placed; index++) {
        const period = ((offset + index) % PERIODS_PER_DAY) + 1;
        const classKey = `${lesson.classGroupId}|${day}|${period}`, staffKey = `${lesson.staffId}|${day}|${period}`;
        if (classBusy.has(classKey) || (lesson.staffId && staffBusy.has(staffKey))) continue;
        classBusy.add(classKey);
        if (lesson.staffId) staffBusy.add(staffKey);
        slots.push({ classGroupId: lesson.classGroupId, day, period, subject: lesson.subject, staffId: lesson.staffId });
        placed = true;
      }
      if (placed) break;
    }
    if (!placed) unplaced.push(lesson);
  }
  // Repair: for a lesson that would not fit, move another lesson of the same class into the class's free
  // slot when that frees a time its teacher has open.
  for (const unplacedLesson of [...unplaced]) {
    const free: [number, number][] = SCHOOL_DAYS.flatMap((day) => Array.from({ length: PERIODS_PER_DAY }, (_, index) => [day, index + 1] as [number, number])).filter(([day, period]) => !classBusy.has(`${unplacedLesson.classGroupId}|${day}|${period}`));
    const count = (subject: string, day: number) => slots.filter((slot) => slot.classGroupId === unplacedLesson.classGroupId && slot.subject === subject && slot.day === day).length;
    const withinDailyCap = (subject: string, day: number, extra: number) => !rules || count(subject, day) + extra <= timetableRules.maxPerDay;
    const swap = free.flatMap(([freeDay, freePeriod]) => slots.filter((slot) =>
      slot.classGroupId === unplacedLesson.classGroupId &&
      (!unplacedLesson.staffId || !staffBusy.has(`${unplacedLesson.staffId}|${slot.day}|${slot.period}`)) && !away(unplacedLesson.staffId, slot.day) &&
      (!slot.staffId || !staffBusy.has(`${slot.staffId}|${freeDay}|${freePeriod}`)) && !away(slot.staffId, freeDay) &&
      // Moving the slot to the free day and putting the unplaced lesson on the slot's day must respect the per-day limit for both subjects.
      withinDailyCap(unplacedLesson.subject, slot.day, slot.subject === unplacedLesson.subject ? 0 : 1) && (slot.day === freeDay || withinDailyCap(slot.subject, freeDay, 1)),
    ).map((slot) => ({ movedSlot: slot, freeDay, freePeriod })))[0];
    if (!swap) continue;
    const { movedSlot: timetableSlot, freeDay: targetDay, freePeriod: targetPeriod } = swap;
    if (timetableSlot.staffId) { staffBusy.delete(`${timetableSlot.staffId}|${timetableSlot.day}|${timetableSlot.period}`); staffBusy.add(`${timetableSlot.staffId}|${targetDay}|${targetPeriod}`); }
    classBusy.add(`${unplacedLesson.classGroupId}|${targetDay}|${targetPeriod}`);
    slots.push({ classGroupId: unplacedLesson.classGroupId, day: timetableSlot.day, period: timetableSlot.period, subject: unplacedLesson.subject, staffId: unplacedLesson.staffId });
    if (unplacedLesson.staffId) staffBusy.add(`${unplacedLesson.staffId}|${timetableSlot.day}|${timetableSlot.period}`);
    Object.assign(timetableSlot, { day: targetDay, period: targetPeriod });
    unplaced.splice(unplaced.indexOf(unplacedLesson), 1);
  }
  for (const followerClass of all.filter((classGroup) => leaderOf.get(classGroup.id) !== classGroup.id)) {
    for (const slot of slots.filter((candidate) => candidate.classGroupId === leaderOf.get(followerClass.id))) slots.push({ ...slot, classGroupId: followerClass.id, staffId: teacherFor(teaching, followerClass.id, slot.subject) });
  }
  return { slots, unplaced };
}
