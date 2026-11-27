// School assistant (blueprint 12 M19): a tool layer for adult users. Every answer comes from a named
// tool that checks the asker's permissions; anything that changes data needs a person to confirm it.
// The demo understands questions with simple rules. Production puts a language model in front of the
// same tools, permissions, refusals, budget and audit.

export type Intent =
  | { kind: 'absent_today' }
  | { kind: 'fees_outstanding' }
  | { kind: 'timetable'; day: 'today' | 'tomorrow' }
  | { kind: 'class_size' }
  | { kind: 'fee_reminder' }
  | { kind: 'help' }
  | { kind: 'refuse'; reason: string }
  | { kind: 'unknown' };

const REFUSALS: [RegExp, string][] = [
  [/\b(predict|will \w+ (fail|pass|become|grow up)|destined|future career|grow up to)\b/i, 'I don’t make predictions about children. I can show attendance and assessment records, which describe what has happened.'],
  [/\b(rank|ranking|worst|dumbest|smartest|best student)\b/i, 'I don’t rank children against each other. Recognition uses published criteria in Student development.'],
  [/\b(diagnos|adhd|autis|dyslex|medical|illness|disease)\b/i, 'I can’t help with medical or diagnostic questions. Please speak to the school nurse or the family.'],
  [/\b(password|login code|activation code|otp)\b/i, 'I never show passwords or sign-in codes.'],
  [/\b(exam (answers|questions)|answer key|question paper)\b/i, 'Exam questions and answers are only available to question authors in the Exams section.'],
  [/\b(phone number|address|where does .* live)\b/i, 'I don’t share contact details. Use Messages to reach a family through the school.'],
];

export function parseQuestion(text: string): Intent {
  const question = text.trim();
  if (!question) return { kind: 'unknown' };
  for (const [pattern, reason] of REFUSALS) if (pattern.test(question)) return { kind: 'refuse', reason };
  if (/\b(help|what can you do)\b/i.test(question)) return { kind: 'help' };
  if (/\b(send|remind|reminder)\b/i.test(question) && /\bfee/i.test(question)) return { kind: 'fee_reminder' };
  if (/\babsen(t|ce|ces)\b|\bwho (is|was) (not|missing)/i.test(question)) return { kind: 'absent_today' };
  if (/\b(fee|fees|owe|outstanding|balance|debt)\b/i.test(question)) return { kind: 'fees_outstanding' };
  if (/\b(timetable|lessons?|periods?|subjects? (today|tomorrow)|what.*on.*(today|tomorrow))\b/i.test(question)) return { kind: 'timetable', day: /tomorrow/i.test(question) ? 'tomorrow' : 'today' };
  if (/\bhow many\b.*\b(students|pupils|children)\b/i.test(question)) return { kind: 'class_size' };
  return { kind: 'unknown' };
}

/** Finds a class named in the question, e.g. "JSS 2A", "jss2a", "Primary 4B". */
export function findClassIn(text: string, classes: { id: string; displayName: string }[]): string | null {
  const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  const normalisedText = normalise(text);
  const hit = classes.map((classGroup) => ({ classGroup, key: normalise(classGroup.displayName.split(' – ')[0]!) })).sort((first, second) => second.key.length - first.key.length).find((candidate) => normalisedText.includes(candidate.key));
  return hit?.classGroup.id ?? null;
}

export const DAILY_BUDGET = 30;
export const SUGGESTIONS: Record<string, string[]> = {
  parent: ['What is on Ifeoma’s timetable tomorrow?', 'How much do I owe in fees?', 'Will Amara become a doctor?'],
  teacher: ['Who is absent today?', 'What is on my timetable tomorrow?', 'How many pupils are in JSS 2A?'],
  leader: ['Who is absent today?', 'How much is outstanding in fees?', 'Send a fee reminder to parents in JSS 2A', 'Rank the worst students in SSS 3A'],
};
