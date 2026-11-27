import type { AnswerValue, ExamAttempt, ExamPaper, ExamSitting, Question } from '../data/types';

// Examination rules (blueprint 14). Every time decision takes `now` from the server's clock, never the
// device's. Review opens only after the whole sitting has closed; a closed attempt never reopens.

export const ANSWER_GRACE_MS = 5_000;
const toMillis = (isoDateTime: string) => Date.parse(isoDateTime);
const toIsoDateTime = (millis: number) => new Date(millis).toISOString();

/** min(started + duration + extension, hard close). */
export function deadlineFor(startedAt: string, paper: Pick<ExamPaper, 'durationMinutes'>, extensionSeconds: number, sitting: Pick<ExamSitting, 'hardCloseAt'>): string {
  return toIsoDateTime(Math.min(toMillis(startedAt) + paper.durationMinutes * 60_000 + extensionSeconds * 1000, toMillis(sitting.hardCloseAt)));
}

/** An answer counts only up to the deadline plus a short network grace. */
export const acceptsAnswer = (deadlineAt: string, now: number) => now <= toMillis(deadlineAt) + ANSWER_GRACE_MS;

export const sittingClosed = (examSitting: ExamSitting, now: number) => !!examSitting.closedAt || now >= toMillis(examSitting.hardCloseAt);
export const sittingCloseTime = (examSitting: ExamSitting) => examSitting.closedAt ?? examSitting.hardCloseAt;

/**
 * Moves an attempt forward in time: auto-submits at the deadline, waits for the sitting to close, opens
 * and expires the review. Pure: returns the updated attempt.
 */
export function advance(examAttempt: ExamAttempt, examSitting: ExamSitting, paper: ExamPaper, now: number): ExamAttempt {
  const next = { ...examAttempt };
  if (next.state === 'in_progress' && now >= toMillis(next.deadlineAt!)) Object.assign(next, { state: 'submitted', submittedAt: next.deadlineAt, autoSubmitted: true });
  if (next.state === 'submitted') {
    if (!paper.review.enabled || paper.review.durationMinutes === 0) Object.assign(next, { state: 'closed', closedAt: next.submittedAt, closeReason: 'no_review' });
    else next.state = 'awaiting_review';
  }
  if (next.state === 'awaiting_review' && sittingClosed(examSitting, now)) {
    const opens = toMillis(sittingCloseTime(examSitting));
    Object.assign(next, { state: 'in_review', reviewOpensAt: toIsoDateTime(opens), reviewClosesAt: toIsoDateTime(opens + paper.review.durationMinutes * 60_000) });
  }
  if (next.state === 'in_review' && now >= toMillis(next.reviewClosesAt!)) Object.assign(next, { state: 'closed', closedAt: next.reviewClosesAt, closeReason: 'review_expired' });
  // A candidate who never started is closed when the sitting closes (marked absent by the absence of an attempt).
  return next;
}

/** Deterministic per-attempt shuffle so a reload shows the same order. */
export function shuffled<Item>(items: Item[], seed: string): Item[] {
  let hash = [...seed].reduce((total, character) => (Math.imul(total ^ character.charCodeAt(0), 16777619) >>> 0), 2166136261);
  const out = [...items];
  for (let index = out.length - 1; index > 0; index--) {
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0;
    const swapIndex = hash % (index + 1);
    [out[index], out[swapIndex]] = [out[swapIndex]!, out[index]!];
  }
  return out;
}

// Marking ---------------------------------------------------------------------------------------------

/** A blank in a gap question's stem: three or more underscores. */
export const BLANK = /_{3,}/g;
export const blankCount = (stem: string) => stem.match(BLANK)?.length ?? 0;
export const MAX_GAP_ANSWER_LENGTH = 80;
export const MAX_THEORY_ANSWER_LENGTH = 6_000;

/** Gap answers compare without case, extra spaces or a trailing full stop: "  Place. " matches "place". */
export const normaliseGapAnswer = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.,;:!]+$/, '');

/** Marks the computer can award: objective and gap questions, and blank theory answers (0). Null = a teacher marks it. */
export function autoMarks(question: Question, answer: AnswerValue | undefined): number | null {
  if (question.kind === 'objective') return answer === question.answer ? question.marks : 0;
  if (question.kind === 'gap') {
    const given = Array.isArray(answer) ? answer : [];
    return (question.gapAnswers ?? []).filter((accepted, index) => given[index] !== undefined && accepted.map(normaliseGapAnswer).includes(normaliseGapAnswer(given[index]!))).length;
  }
  return typeof answer === 'string' && answer.trim() ? null : 0;
}

const awarded = (question: Question, answer: AnswerValue | undefined, theoryMarks: Record<string, number>) => autoMarks(question, answer) ?? theoryMarks[question.id] ?? 0;

/** Total marks awarded so far (theory counts once a teacher has marked it). */
export function scoreOf(answers: Record<string, AnswerValue>, questions: Question[], theoryMarks: Record<string, number> = {}): number {
  return questions.reduce((total, question) => total + awarded(question, answers[question.id], theoryMarks), 0);
}

export const maxMarks = (questions: Question[]) => questions.reduce((total, question) => total + question.marks, 0);

/** Theory questions this candidate answered that no teacher has marked yet. */
export const awaitingMarking = (answers: Record<string, AnswerValue>, questions: Question[], theoryMarks: Record<string, number> = {}) =>
  questions.filter((question) => autoMarks(question, answers[question.id]) === null && theoryMarks[question.id] === undefined);

/** Per-topic marks awarded/available, for school and parent analytics after closure (no question content). */
export function topicBreakdown(answers: Record<string, AnswerValue>, questions: Question[], theoryMarks: Record<string, number> = {}) {
  const byTopic = new Map<string, { topic: string; correct: number; total: number }>();
  for (const question of questions) {
    const topicTally = byTopic.get(question.topic) ?? { topic: question.topic, correct: 0, total: 0 };
    topicTally.total += question.marks;
    topicTally.correct += awarded(question, answers[question.id], theoryMarks);
    byTopic.set(question.topic, topicTally);
  }
  return [...byTopic.values()];
}

/** Whether a saved answer has the right shape for its question. */
export function answerFits(question: Question, answer: AnswerValue): boolean {
  if (question.kind === 'objective') return Number.isInteger(answer) && (answer as number) >= 0 && (answer as number) < question.options.length;
  if (question.kind === 'gap') return Array.isArray(answer) && answer.length === blankCount(question.stem) && answer.every((entry) => typeof entry === 'string' && entry.length <= MAX_GAP_ANSWER_LENGTH);
  return typeof answer === 'string' && answer.length <= MAX_THEORY_ANSWER_LENGTH;
}

// Desk sign-in ----------------------------------------------------------------------------------------

const nameParts = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z']+/).filter(Boolean);

/**
 * Candidates whose name matches what was typed at the desk: first and last name in any order, plus any middle
 * names typed (accents and case ignored). Several matches (namesakes) are told apart on the confirm screen.
 */
export function matchCandidates<Candidate extends { firstName: string; lastName: string; middleName?: string }>(typed: string, candidates: Candidate[]): Candidate[] {
  const typedParts = nameParts(typed);
  return candidates.filter((candidate) => {
    const own = [...nameParts(candidate.firstName), ...nameParts(candidate.middleName ?? ''), ...nameParts(candidate.lastName)];
    return typedParts.length >= 2 && typedParts.every((part) => own.includes(part)) && nameParts(candidate.firstName).some((part) => typedParts.includes(part)) && nameParts(candidate.lastName).some((part) => typedParts.includes(part));
  });
}

/** Desk passwords: 6 to 20 letters, digits or hyphens. Compared without case, so a candidate's caps lock doesn't matter. */
export const PASSWORD_PATTERN = /^[A-Za-z0-9-]{6,20}$/;
export const samePassword = (typed: string, password: string) => typed.trim().toUpperCase() === password.toUpperCase();
/** Failed sign-ins allowed per desk in any 5 minutes, before it asks for the invigilator. */
export const MAX_FAILED_SIGN_INS = 5;
export const SIGN_IN_WINDOW_MS = 5 * 60_000;

// Local-network CBT (blueprint 12 M23) ------------------------------------------------------------------

export const MAX_CLOCK_OFFSET_MS = 2_000;
export const MAX_SYNC_AGE_MS = 24 * 60 * 60_000;

/** A hall server may run a sitting only with an accurate clock and a recent sync (content and candidates). */
export function localReadiness(server: { clockOffsetMs: number; lastSyncAt: string }, now: number): { ok: boolean; reason: string } {
  if (Math.abs(server.clockOffsetMs) > MAX_CLOCK_OFFSET_MS) return { ok: false, reason: `Clock is ${(server.clockOffsetMs / 1000).toFixed(1)} s out; it must be within ${MAX_CLOCK_OFFSET_MS / 1000} s` };
  if (now - Date.parse(server.lastSyncAt) > MAX_SYNC_AGE_MS) return { ok: false, reason: 'Last sync is more than 24 hours old; sync before the sitting' };
  return { ok: true, reason: 'Ready' };
}
