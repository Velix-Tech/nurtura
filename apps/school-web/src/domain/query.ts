import type { AttendanceEntry, ScoreRow } from '../data/types';
import { formatNaira } from './money';

// Question builder for analytics (rule-based, no AI). A question is picked from dropdowns, so it is always one
// the school's records can answer exactly, and the same question always gives the same answer.

export type QuestionKind = 'top' | 'lowest' | 'below' | 'class_average' | 'most_absent' | 'not_scored' | 'fees_owing';
export type Measure = 'overall' | 'attendance' | `subject:${string}`;

export interface AnalyticsQuestion {
  kind: QuestionKind;
  /** Score measures: overall average, attendance, or one subject. */
  measure: Measure;
  /** 'all' = every class the asker may see. */
  classGroupId: string;
  /** How many to list (top, lowest, most absent, fees owing). */
  limit: number;
  /** Percentage cut-off for "below". */
  threshold: number;
}

export const QUESTION_LABEL: Record<QuestionKind, string> = {
  top: 'Top students',
  lowest: 'Students who need the most support',
  below: 'Students below a mark',
  class_average: 'Class averages, highest first',
  most_absent: 'Most days absent',
  not_scored: 'Students without a score yet',
  fees_owing: 'Highest fees owing',
};

/** Which dropdowns each question needs. */
export const QUESTION_NEEDS: Record<QuestionKind, { measure?: 'any' | 'subject'; limit?: boolean; threshold?: boolean; finance?: boolean }> = {
  top: { measure: 'any', limit: true },
  lowest: { measure: 'any', limit: true },
  below: { measure: 'any', threshold: true },
  class_average: { measure: 'any' },
  most_absent: { limit: true },
  not_scored: { measure: 'subject' },
  fees_owing: { limit: true, finance: true },
};

export interface QueryData {
  students: { id: string; name: string; classGroupId: string }[];
  classes: { id: string; name: string }[];
  scores: ScoreRow[];
  /** The school's assessment components and their maximum marks (default: 1st CA 20, 2nd CA 20, exam 60). */
  components: { key: 'ca1' | 'ca2' | 'exam'; max: number }[];
  attendance: AttendanceEntry[];
  /** Outstanding balance per student, in kobo; only present for finance roles. */
  owing?: Map<string, number>;
}

export interface QueryRow {
  key: string;
  studentId?: string;
  cells: string[];
}

export interface QueryResult {
  sentence: string;
  columns: string[];
  rows: QueryRow[];
  note?: string;
}

const roundToOneDecimal = (value: number) => Math.round(value * 10) / 10;
const asPercent = (value: number) => `${roundToOneDecimal(value)}%`;

/** Standard competition ranking: equal values share a rank (1, 2, 2, 4). */
export function ranked<Item>(items: Item[], value: (entry: Item) => number, direction: 'desc' | 'asc'): { item: Item; rank: number }[] {
  const sorted = [...items].sort((first, second) => (direction === 'desc' ? value(second) - value(first) : value(first) - value(second)));
  let rank = 0;
  return sorted.map((item, index) => {
    if (index === 0 || value(item) !== value(sorted[index - 1]!)) rank = index + 1;
    return { item, rank };
  });
}

/** Keep everyone ranked within the first `limit` places, so a tie at the cut-off is not hidden. */
const withinLimit = <Item>(rankedItems: { item: Item; rank: number }[], limit: number) => rankedItems.filter((entry) => entry.rank <= limit);

/** The question as a sentence, shown above the answer so it is clear what was asked. */
export function describe(analyticsQuestion: AnalyticsQuestion, className: (id: string) => string): string {
  const where = analyticsQuestion.classGroupId === 'all' ? 'all my classes' : className(analyticsQuestion.classGroupId);
  const what = analyticsQuestion.measure === 'overall' ? 'overall average' : analyticsQuestion.measure === 'attendance' ? 'attendance' : analyticsQuestion.measure.slice('subject:'.length);
  switch (analyticsQuestion.kind) {
    case 'top': return `Top ${analyticsQuestion.limit} students by ${what}, ${where}`;
    case 'lowest': return `${analyticsQuestion.limit} students with the lowest ${what}, ${where}`;
    case 'below': return `Students below ${analyticsQuestion.threshold}% in ${what}, ${where}`;
    case 'class_average': return `Class averages for ${what}, ${where}`;
    case 'most_absent': return `${analyticsQuestion.limit} students absent most often, ${where}`;
    case 'not_scored': return `Students without a ${what} score yet, ${where}`;
    case 'fees_owing': return `${analyticsQuestion.limit} highest fee balances, ${where}`;
  }
}

/** Each student's value for a measure (a percentage), or null when there is nothing recorded yet. */
function valuesFor(measure: Measure, queryData: QueryData): Map<string, number | null> {
  const out = new Map<string, number | null>();
  for (const student of queryData.students) {
    if (measure === 'attendance') {
      const mine = queryData.attendance.filter((attendanceEntry) => attendanceEntry.studentId === student.id);
      out.set(student.id, mine.length ? (mine.filter((attendanceEntry) => attendanceEntry.status === 'present' || attendanceEntry.status === 'late').length / mine.length) * 100 : null);
      continue;
    }
    const rows = queryData.scores.filter((score) => score.studentId === student.id && (measure === 'overall' || score.subject === measure.slice('subject:'.length)));
    // A percentage of what has been assessed so far: before exams, CA marks out of the CA maximum.
    const entered = rows.flatMap((row) => {
      const done = queryData.components.filter((component) => row[component.key] !== null);
      const max = done.reduce((total, component) => total + component.max, 0);
      return max ? [(done.reduce((total, component) => total + row[component.key]!, 0) / max) * 100] : [];
    });
    out.set(student.id, entered.length ? entered.reduce((total, percentage) => total + percentage, 0) / entered.length : null);
  }
  return out;
}

export function runQuestion(analyticsQuestion: AnalyticsQuestion, queryData: QueryData, className: (id: string) => string): QueryResult {
  const sentence = describe(analyticsQuestion, className);
  const shortClassName = (id: string) => className(id).split(' – ')[0]!;

  if (analyticsQuestion.kind === 'fees_owing') {
    if (!queryData.owing) return { sentence, columns: [], rows: [], note: 'Fee balances are only shown to finance staff and the proprietor.' };
    const owing = queryData.students.map((student) => ({ student, kobo: queryData.owing!.get(student.id) ?? 0 })).filter((entry) => entry.kobo > 0);
    const rows = withinLimit(ranked(owing, (entry) => entry.kobo, 'desc'), analyticsQuestion.limit);
    return { sentence, columns: ['Rank', 'Student', 'Class', 'Outstanding'], rows: rows.map(({ item, rank }) => ({ key: item.student.id, studentId: item.student.id, cells: [String(rank), item.student.name, shortClassName(item.student.classGroupId), formatNaira(item.kobo)] })), note: owing.length === 0 ? 'Nobody owes fees.' : undefined };
  }

  if (analyticsQuestion.kind === 'most_absent') {
    const days = new Set(queryData.attendance.map((attendanceEntry) => attendanceEntry.date)).size;
    const counts = queryData.students.map((student) => ({ student, absences: queryData.attendance.filter((attendanceEntry) => attendanceEntry.studentId === student.id && attendanceEntry.status === 'absent').length })).filter((entry) => entry.absences > 0);
    const rows = withinLimit(ranked(counts, (entry) => entry.absences, 'desc'), analyticsQuestion.limit);
    return { sentence, columns: ['Rank', 'Student', 'Class', 'Days absent'], rows: rows.map(({ item, rank }) => ({ key: item.student.id, studentId: item.student.id, cells: [String(rank), item.student.name, shortClassName(item.student.classGroupId), `${item.absences} of ${days}`] })), note: counts.length === 0 ? `No absences in the last ${days} school days.` : `Over the last ${days} school days on record. Excused absences are not counted.` };
  }

  if (analyticsQuestion.kind === 'not_scored') {
    const subject = analyticsQuestion.measure.slice('subject:'.length);
    const missing = queryData.students.filter((student) => {
      const row = queryData.scores.find((score) => score.studentId === student.id && score.subject === subject);
      return row && (row.ca1 === null || row.ca2 === null);
    });
    return { sentence, columns: ['Student', 'Class', 'Missing'], rows: missing.map((student) => { const scoreRow = queryData.scores.find((score) => score.studentId === student.id && score.subject === subject)!; return { key: student.id, studentId: student.id, cells: [student.name, shortClassName(student.classGroupId), [scoreRow.ca1 === null && '1st CA', scoreRow.ca2 === null && '2nd CA'].filter(Boolean).join(', ')] }; }), note: missing.length === 0 ? 'Every student has both CA scores.' : 'Only continuous assessments are checked; exam scores are entered once exams begin.' };
  }

  const values = valuesFor(analyticsQuestion.measure, queryData);
  const unscored = queryData.students.filter((student) => values.get(student.id) === null).length;
  const soFar = analyticsQuestion.measure !== 'attendance' && queryData.scores.some((score) => queryData.components.some((component) => score[component.key] === null)) ? 'Scores are percentages of the assessments entered so far.' : undefined;
  const gap = unscored ? `${unscored} student${unscored === 1 ? ' has' : 's have'} no ${analyticsQuestion.measure === 'attendance' ? 'attendance' : 'scores'} recorded yet and ${unscored === 1 ? 'is' : 'are'} not included.` : undefined;
  const label = analyticsQuestion.measure === 'attendance' ? 'Attendance' : analyticsQuestion.measure === 'overall' ? 'Average' : 'Score';

  if (analyticsQuestion.kind === 'class_average') {
    const perClass = queryData.classes
      .map((classGroup) => { const classValues = queryData.students.filter((student) => student.classGroupId === classGroup.id).map((student) => values.get(student.id)).filter((value): value is number => value != null); return { classGroup, average: classValues.length ? classValues.reduce((total, value) => total + value, 0) / classValues.length : null, studentCount: classValues.length }; })
      .filter((entry): entry is { classGroup: { id: string; name: string }; average: number; studentCount: number } => entry.average !== null);
    return { sentence, columns: ['Rank', 'Class', label, 'Students counted'], rows: ranked(perClass, (entry) => roundToOneDecimal(entry.average), 'desc').map(({ item, rank }) => ({ key: item.classGroup.id, cells: [String(rank), item.classGroup.name, asPercent(item.average), String(item.studentCount)] })), note: perClass.length === 0 ? 'Nothing recorded yet.' : [gap, soFar].filter(Boolean).join(' ') || undefined };
  }

  const scored = queryData.students.flatMap((student) => { const studentValue = values.get(student.id); return studentValue == null ? [] : [{ student, value: roundToOneDecimal(studentValue) }]; });
  const rows = analyticsQuestion.kind === 'below'
    ? ranked(scored.filter((entry) => entry.value < analyticsQuestion.threshold), (entry) => entry.value, 'asc')
    : withinLimit(ranked(scored, (entry) => entry.value, analyticsQuestion.kind === 'top' ? 'desc' : 'asc'), analyticsQuestion.limit);
  const tieNote = analyticsQuestion.kind !== 'below' && rows.length > analyticsQuestion.limit ? `Includes ${rows.length - analyticsQuestion.limit} more because of a tie at the cut-off.` : undefined;
  return {
    sentence,
    columns: analyticsQuestion.kind === 'below' ? ['Student', 'Class', label] : ['Rank', 'Student', 'Class', label],
    rows: rows.map(({ item, rank }) => ({ key: item.student.id, studentId: item.student.id, cells: analyticsQuestion.kind === 'below' ? [item.student.name, shortClassName(item.student.classGroupId), asPercent(item.value)] : [String(rank), item.student.name, shortClassName(item.student.classGroupId), asPercent(item.value)] })),
    note: [rows.length === 0 ? (analyticsQuestion.kind === 'below' ? `Nobody is below ${analyticsQuestion.threshold}%.` : 'Nothing recorded yet.') : undefined, tieNote, gap, soFar].filter(Boolean).join(' ') || undefined,
  };
}
