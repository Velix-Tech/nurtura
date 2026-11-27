import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { RichText } from '../../components/RichText';
import { Button, ErrorNote, Modal, Textarea } from '../../components/ui';
import type { api } from '../../data/api';
import { useSaveAnswer, useSubmitAttempt } from '../../data/queries';
import type { AnswerValue } from '../../data/types';
import { BLANK, blankCount, MAX_GAP_ANSWER_LENGTH, MAX_THEORY_ANSWER_LENGTH } from '../../domain/cbt';

export type ExamScreen = Extract<Awaited<ReturnType<typeof api.desk>>, { phase: 'exam' }>;
type ExamQuestion = ExamScreen['questions'][number];

const TEXT_SAVE_DELAY_MS = 800;
export const optionLetter = (optionIndex: number) => String.fromCharCode(65 + optionIndex);
export const marksLabel = (marks: number) => `${marks} mark${marks === 1 ? '' : 's'}`;
export const formatMinutesSeconds = (millisecondsLeft: number) => {
  const totalSeconds = Math.max(0, Math.ceil(millisecondsLeft / 1000));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
};

const isAnswered = (answer: AnswerValue | undefined) =>
  typeof answer === 'number' || (Array.isArray(answer) ? answer.some((blank) => blank.trim()) : !!answer?.trim());

/**
 * The questions on the desk. The candidate's own edits (`localAnswers`) win over what the poll brings back, so
 * typing is never overwritten. Text answers save after a pause, on blur, on navigation and before submitting.
 */
export function DeskExam({ token, screen, serverNow }: { token: string; screen: ExamScreen; serverNow: number }) {
  const save = useSaveAnswer();
  const submit = useSubmitAttempt();
  const [questionIndex, setQuestionIndex] = useState(0);
  const [localAnswers, setLocalAnswers] = useState<Record<string, AnswerValue>>({});
  const [hasUnsavedTyping, setHasUnsavedTyping] = useState(false);
  const [confirmingSubmit, setConfirmingSubmit] = useState(false);
  const unsaved = useRef(new Map<string, AnswerValue>());
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const answers = { ...screen.answers, ...localAnswers };
  const question = screen.questions[Math.min(questionIndex, screen.questions.length - 1)]!;
  const millisecondsLeft = Date.parse(screen.deadlineAt) - serverNow;
  const minutesLeft = Math.ceil(Math.max(0, millisecondsLeft) / 60_000);
  const unansweredCount = screen.questions.filter((examQuestion) => !isAnswered(answers[examQuestion.id])).length;

  /** Sends every unsaved answer. A failed save goes back in the queue (unless newer typing replaced it) so it is retried. */
  const flush = () => {
    clearTimeout(saveTimer.current);
    setHasUnsavedTyping(false);
    const pending = [...unsaved.current];
    unsaved.current.clear();
    return Promise.all(pending.map(([questionId, answer]) =>
      save.mutateAsync({ token, questionId, answer }).catch((error: unknown) => {
        if (!unsaved.current.has(questionId)) unsaved.current.set(questionId, answer);
        throw error;
      }),
    ));
  };
  const ignoreFailure = () => {}; // the error shows through save.error
  const record = (answer: AnswerValue, saveNow: boolean) => {
    setLocalAnswers((previous) => ({ ...previous, [question.id]: answer }));
    unsaved.current.set(question.id, answer);
    if (saveNow) return void flush().catch(ignoreFailure);
    setHasUnsavedTyping(true);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => flush().catch(ignoreFailure), TEXT_SAVE_DELAY_MS);
  };
  const goTo = (nextIndex: number) => {
    flush().catch(ignoreFailure);
    setQuestionIndex(nextIndex);
  };
  const submitAnswers = async () => {
    try { await flush(); } catch { return; } // don't submit over an answer that didn't save
    submit.mutate({ token });
  };

  const saveStatus = save.isPending ? 'Saving…' : save.error || hasUnsavedTyping || !isAnswered(answers[question.id]) ? '' : 'Saved';
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col p-4 sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">{screen.candidate.name} · {screen.candidate.nurturaId}</p>
          <h1 className="text-lg font-semibold">{screen.title}</h1>
        </div>
        <p role="timer" className={clsx('rounded-lg px-3 py-1.5 text-xl font-semibold tabular-nums', millisecondsLeft < 120_000 ? 'bg-red-100 text-red-800' : 'bg-white ring-1 ring-line')}>
          <span className="sr-only">Time left </span>{formatMinutesSeconds(millisecondsLeft)}
        </p>
        {/* Announced once a minute only, so a screen reader isn't read the clock every second. */}
        <p className="sr-only" aria-live="polite">{minutesLeft} minute{minutesLeft === 1 ? '' : 's'} left</p>
      </header>

      <section className="flex-1 rounded-2xl border border-line bg-white p-4 sm:p-6">
        <p className="mb-2 flex justify-between gap-3 text-sm text-muted">
          <span>Question {questionIndex + 1} of {screen.questions.length}</span>
          <span>{marksLabel(question.marks)}</span>
        </p>
        {question.image && <img src={question.image} alt={`Figure for question ${questionIndex + 1}`} className="mb-4 max-h-80 max-w-full rounded-lg border border-line" />}
        {question.kind === 'objective' && (
          <ObjectiveAnswer question={question} questionNumber={questionIndex + 1} chosen={answers[question.id]} onChoose={(optionIndex) => record(optionIndex, true)} />
        )}
        {question.kind === 'gap' && (
          <GapAnswer key={question.id} question={question} given={answers[question.id]} onType={(blanks) => record(blanks, false)} onBlur={() => flush().catch(ignoreFailure)} />
        )}
        {question.kind === 'theory' && (
          <TheoryAnswer key={question.id} question={question} questionNumber={questionIndex + 1} given={answers[question.id]} onType={(text) => record(text, false)} onBlur={() => flush().catch(ignoreFailure)} />
        )}
        <p className="mt-3 min-h-5 text-xs text-muted">{saveStatus}</p>
        <ErrorNote error={save.error} />
      </section>

      <nav className="mt-4 flex flex-wrap gap-2" aria-label="Questions">
        {screen.questions.map((examQuestion, paletteIndex) => (
          <button
            key={examQuestion.id}
            onClick={() => goTo(paletteIndex)}
            aria-current={paletteIndex === questionIndex ? 'step' : undefined}
            aria-label={`Question ${paletteIndex + 1}${isAnswered(answers[examQuestion.id]) ? ', answered' : ''}`}
            className={clsx('size-10 rounded-lg text-sm font-medium', paletteIndex === questionIndex ? 'bg-brand-700 text-white' : isAnswered(answers[examQuestion.id]) ? 'bg-brand-100 text-brand-900' : 'bg-white ring-1 ring-line')}
          >
            {paletteIndex + 1}
          </button>
        ))}
      </nav>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" className="min-h-12" disabled={questionIndex === 0} onClick={() => goTo(questionIndex - 1)}>Previous</Button>
        <Button variant="secondary" className="min-h-12" disabled={questionIndex === screen.questions.length - 1} onClick={() => goTo(questionIndex + 1)}>Next</Button>
        <Button className="ml-auto min-h-12" onClick={() => setConfirmingSubmit(true)}>Submit exam</Button>
      </div>

      <Modal
        open={confirmingSubmit}
        onClose={() => setConfirmingSubmit(false)}
        title="Submit your exam?"
        footer={<>
          <Button variant="secondary" onClick={() => setConfirmingSubmit(false)}>Keep writing</Button>
          <Button busy={submit.isPending} onClick={submitAnswers}>Submit my answers</Button>
        </>}
      >
        <p>{unansweredCount === 0 ? 'You have answered every question.' : `You have ${unansweredCount} unanswered question${unansweredCount === 1 ? '' : 's'}.`}</p>
        <p className="text-sm text-muted">Once you submit, you cannot change your answers.</p>
        <ErrorNote error={submit.error ?? save.error} />
      </Modal>
    </div>
  );
}

function ObjectiveAnswer({ question, questionNumber, chosen, onChoose }: { question: ExamQuestion; questionNumber: number; chosen: AnswerValue | undefined; onChoose: (optionIndex: number) => void }) {
  const stemId = `stem-${question.id}`;
  return (
    <>
      <h2 id={stemId} className="mb-5 text-lg font-medium"><RichText source={question.stem} /></h2>
      <div role="radiogroup" aria-labelledby={stemId} className="space-y-2">
        {question.options.map((option, optionIndex) => (
          <label key={optionIndex} className={clsx('flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600', chosen === optionIndex ? 'border-brand-700 bg-brand-50' : 'border-line hover:bg-canvas')}>
            <input type="radio" name={`question-${questionNumber}`} className="sr-only" checked={chosen === optionIndex} onChange={() => onChoose(optionIndex)} />
            <span aria-hidden className={clsx('flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold', chosen === optionIndex ? 'border-brand-700 bg-brand-700 text-white' : 'border-line')}>{optionLetter(optionIndex)}</span>
            <span className="sr-only">{optionLetter(optionIndex)}.</span>
            <RichText source={option} />
          </label>
        ))}
      </div>
    </>
  );
}

function GapAnswer({ question, given, onType, onBlur }: { question: ExamQuestion; given: AnswerValue | undefined; onType: (blanks: string[]) => void; onBlur: () => void }) {
  const count = blankCount(question.stem);
  const blanks = Array.isArray(given) && given.length === count ? given : Array<string>(count).fill('');
  return (
    <p className="text-lg leading-loose">
      {question.stem.split(BLANK).map((piece, pieceIndex) => (
        <span key={pieceIndex}>
          <RichText source={piece} />
          {pieceIndex < count && (
            <input
              aria-label={`Blank ${pieceIndex + 1} of ${count}`}
              autoComplete="off"
              spellCheck={false}
              maxLength={MAX_GAP_ANSWER_LENGTH}
              value={blanks[pieceIndex]}
              onChange={(event) => onType(blanks.map((blank, blankIndex) => (blankIndex === pieceIndex ? event.target.value : blank)))}
              onBlur={onBlur}
              className="mx-1 inline-block w-40 max-w-full rounded-md border-0 border-b-2 border-brand-600 bg-brand-50/50 px-2 py-1 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            />
          )}
        </span>
      ))}
    </p>
  );
}

function TheoryAnswer({ question, questionNumber, given, onType, onBlur }: { question: ExamQuestion; questionNumber: number; given: AnswerValue | undefined; onType: (text: string) => void; onBlur: () => void }) {
  const text = typeof given === 'string' ? given : '';
  const answerId = `answer-${question.id}`;
  return (
    <>
      <h2 className="mb-4 text-lg font-medium"><RichText source={question.stem} /></h2>
      <label htmlFor={answerId} className="mb-1.5 block text-sm font-medium">Your answer to question {questionNumber}</label>
      <Textarea id={answerId} rows={10} maxLength={MAX_THEORY_ANSWER_LENGTH} value={text} onChange={(event) => onType(event.target.value)} onBlur={onBlur} />
      <p className="mt-1 text-right text-xs text-muted tabular-nums">{text.length} / {MAX_THEORY_ANSWER_LENGTH} characters</p>
    </>
  );
}
