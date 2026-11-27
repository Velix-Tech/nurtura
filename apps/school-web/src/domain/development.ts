import type { AttendanceEntry, Observation, RecognitionCategory, ScoreRow } from '../data/types';

// Student development (PRD §4.11): observations stay revisable and never label a child; recognition uses
// published criteria applied the same way to everyone, and a person always makes the final decision.

export const OBSERVATION_CATEGORIES = [
  'Sports and athletics', 'Arts, music and creativity', 'Leadership', 'Communication', 'Practical and technical skills',
  'Innovation and problem-solving', 'Community service', 'Collaboration and responsibility', 'Learning support',
];

// Words that tend to fix a child in a box. A gentle prompt, not a block.
const LABELS = ['always', 'never', 'lazy', 'stupid', 'slow learner', 'troublemaker', 'destined', 'born to', 'will become', 'hopeless', 'naturally gifted'];

/** Phrases worth rewording before saving an observation. */
/** Parents may have read it: it is (or once was) shared with them, so it can only be withdrawn, not deleted. */
export const wasShared = (observation: Pick<Observation, 'visibility' | 'revisions'>): boolean => observation.visibility === 'parents' || observation.revisions.some((revision) => revision.visibility === 'parents');

export const labelWarnings = (text: string): string[] => LABELS.filter((label) => new RegExp(`\\b${label}\\b`, 'i').test(text));

/** Continuous-assessment average as a percentage (CA1 + CA2 out of 40), across subjects with both CAs. */
export function caAverage(rows: ScoreRow[]): number | null {
  const done = rows.filter((row) => row.ca1 !== null && row.ca2 !== null);
  if (!done.length) return null;
  return Math.round((done.reduce((total, scoreRow) => total + scoreRow.ca1! + scoreRow.ca2!, 0) / (done.length * 40)) * 1000) / 10;
}

export const attendanceRate = (entries: AttendanceEntry[]): number | null => {
  if (!entries.length) return null;
  return Math.round((entries.filter((entry) => entry.status === 'present' || entry.status === 'late').length / entries.length) * 1000) / 10;
};

/**
 * Whether a child meets a rule-based category, with the reason in plain words. Every condition in the rule
 * must hold. Missing data never counts against a child silently: it is reported as "not enough data".
 */
export function checkRule(
  category: RecognitionCategory,
  data: { attendance: number | null; average: number | null; previousAverage: number | null },
): { eligible: boolean; reason: string } {
  const rule = category.rule ?? {};
  const parts: string[] = [];
  let ok = true;
  if (rule.attendanceMin !== undefined) {
    if (data.attendance === null) return { eligible: false, reason: 'Not enough attendance data' };
    parts.push(`attendance ${data.attendance}% (needs ${rule.attendanceMin}%)`);
    ok &&= data.attendance >= rule.attendanceMin;
  }
  if (rule.averageMin !== undefined) {
    if (data.average === null) return { eligible: false, reason: 'Not enough assessment data' };
    parts.push(`CA average ${data.average}% (needs ${rule.averageMin}%)`);
    ok &&= data.average >= rule.averageMin;
  }
  if (rule.improvementMin !== undefined) {
    if (data.average === null || data.previousAverage === null) return { eligible: false, reason: 'Not enough data to compare with last term' };
    const gain = Math.round((data.average - data.previousAverage) * 10) / 10;
    parts.push(`up ${gain} points on last term (needs ${rule.improvementMin})`);
    ok &&= gain >= rule.improvementMin;
  }
  return { eligible: ok, reason: parts.join('; ') };
}
