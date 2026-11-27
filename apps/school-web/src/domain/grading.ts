import type { AssessmentComponent, AssessmentSetup, GradeBand, ReportCardLine, ScoreRow } from '../data/types';

/** Default Nigerian set-up: two continuous assessments (20 each) and an exam (60), graded A–F. Schools can change it. */
export const DEFAULT_ASSESSMENT: Omit<AssessmentSetup, 'examWindow'> = {
  components: [
    { key: 'ca1', label: '1st CA', max: 20 },
    { key: 'ca2', label: '2nd CA', max: 20 },
    { key: 'exam', label: 'Exam', max: 60 },
  ],
  // Remarks are constructive: no demeaning labels (PRD §4.10).
  bands: [
    { min: 70, grade: 'A', remark: 'Excellent' },
    { min: 60, grade: 'B', remark: 'Very good' },
    { min: 50, grade: 'C', remark: 'Good' },
    { min: 45, grade: 'D', remark: 'Fair' },
    { min: 40, grade: 'E', remark: 'Pass' },
    { min: 0, grade: 'F', remark: 'Needs more support' },
  ],
};

export function gradeFor(total: number, bands: GradeBand[]): GradeBand {
  const band = [...bands].sort((first, second) => second.min - first.min).find((candidate) => total >= candidate.min);
  if (!band) throw new Error('Grade bands must start at 0');
  return band;
}

/** Sum of the components entered so far; `complete` only when every component has a score. */
export function totalOf(row: Pick<ScoreRow, 'ca1' | 'ca2' | 'exam'>): { total: number; complete: boolean } {
  const parts = [row.ca1, row.ca2, row.exam];
  return { total: parts.reduce<number>((total, part) => total + (part ?? 0), 0), complete: parts.every((part) => part !== null) };
}

/** Parses a score typed by a teacher. Empty means "not entered yet". */
export function parseScore(input: string, component: AssessmentComponent): { value: number | null; error?: string } {
  const trimmed = input.trim();
  if (trimmed === '') return { value: null };
  if (!/^\d+(\.\d)?$/.test(trimmed)) return { value: null, error: 'Numbers only, e.g. 14 or 14.5' };
  const value = Number(trimmed);
  if (value > component.max) return { value: null, error: `Maximum is ${component.max}` };
  return { value };
}

export const averageOf = (lines: Pick<ReportCardLine, 'total'>[]): number =>
  lines.length === 0 ? 0 : Math.round((lines.reduce((total, line) => total + line.total, 0) / lines.length) * 10) / 10;
