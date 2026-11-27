import { Link, useSearch } from '@tanstack/react-router';
import clsx from 'clsx';
import { CheckCircle2, CircleDashed, Lock, XCircle } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { RichText } from '../components/RichText';
import { Button, Card, ErrorNote, Field, Input } from '../components/ui';
import type { api } from '../data/api';
import { useDesk, useDeskSignIn, useDeskStart } from '../data/queries';
import { BLANK } from '../domain/cbt';
import { DeskExam, formatMinutesSeconds, marksLabel, optionLetter } from './exams/DeskExam';

type DeskScreen = Awaited<ReturnType<typeof api.desk>>;
type ReviewScreen = Extract<DeskScreen, { phase: 'review' }>;

/**
 * The candidate's screen on a registered CBT desk (kiosk), opened as /cbt?device=<desk token>. Students never sign
 * in to Nurtura: they type the exam password and their name, confirm their details, and their time starts on the
 * server. Everything shown comes from the server for this desk.
 */
export function CbtScreen() {
  const { device: token } = useSearch({ from: '/cbt' });
  const desk = useDesk(token);
  // Interpolate the server clock between one-second polls so the countdown moves smoothly.
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const [, setTick] = useState(0);
  useEffect(() => { setFetchedAt(Date.now()); }, [desk.dataUpdatedAt]);
  useEffect(() => { const timer = setInterval(() => setTick((count) => count + 1), 500); return () => clearInterval(timer); }, []);

  const screen = desk.data;
  const serverNow = screen ? Date.parse(screen.now) + (Date.now() - fetchedAt) : 0;
  const shell = (children: ReactNode) => (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-slate-50 text-ink select-none">
      {screen && 'candidate' in screen && screen.phase !== 'closed' && (
        // Watermark: discourages photographs of the screen.
        <div aria-hidden className="pointer-events-none fixed inset-0 z-0 flex flex-wrap content-start gap-16 overflow-hidden p-8 text-sm font-semibold text-slate-900/[0.05]">
          {Array.from({ length: 40 }, (_, watermarkIndex) => <span key={watermarkIndex} className="-rotate-12">{screen.candidate.name} · {screen.candidate.nurturaId}</span>)}
        </div>
      )}
      <div className="relative z-10 flex flex-1 flex-col">{children}</div>
      <p className="relative z-10 p-3 text-center text-[11px] text-muted">Demo: this is the candidate’s desk screen. <Link to="/exams" className="underline">Back to the console</Link></p>
    </div>
  );
  const message = (icon: ReactNode, title: string, body: ReactNode) => shell(
    <div className="m-auto max-w-md p-6 text-center">
      {icon}
      <h1 className="text-xl font-semibold">{title}</h1>
      <div className="mt-2 text-muted">{body}</div>
    </div>,
  );

  if (!token) return message(<Lock className="mx-auto mb-4 size-10 text-muted" aria-hidden />, 'Desk not registered', 'This desk is not registered for exams. Ask the exam officer to register it.');
  if (desk.error) return message(<Lock className="mx-auto mb-4 size-10 text-muted" aria-hidden />, 'Desk not available', <ErrorNote error={desk.error} />);
  if (!screen) return shell(<p className="m-auto text-muted">Connecting…</p>);

  if (screen.phase === 'sign_in') return shell(<DeskSignIn token={token} deskLabel={screen.desk} />);
  if (screen.phase === 'exam') return shell(<DeskExam token={token} screen={screen} serverNow={serverNow} />);
  if (screen.phase === 'review') return shell(<DeskReview screen={screen} serverNow={serverNow} />);
  if (screen.phase === 'waiting') {
    return message(<CheckCircle2 className="mx-auto mb-4 size-10 text-emerald-600" aria-hidden />, 'Your answers are in',
      'Please stay seated quietly. The questions are no longer on screen. If there is a review, it opens for everyone at the same time once the whole sitting has closed.');
  }
  return message(<Lock className="mx-auto mb-4 size-10 text-muted" aria-hidden />, 'Session ended',
    'This examination is closed. Questions and review are no longer available on any device. Your school will share your results.');
}

type Matches = Awaited<ReturnType<typeof api.deskSignIn>>;

/** Password and name, then the candidate confirms which record is theirs. The password lives only in this state. */
function DeskSignIn({ token, deskLabel }: { token: string; deskLabel: string }) {
  const signIn = useDeskSignIn();
  const start = useDeskStart();
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [found, setFound] = useState<Matches>();

  const findMe = (event: FormEvent) => {
    event.preventDefault();
    signIn.mutate({ token, password, fullName }, { onSuccess: setFound });
  };
  const startExam = (studentId: string) =>
    start.mutate({ token, password, studentId }, { onSuccess: () => { setPassword(''); setFound(undefined); } });
  const notMe = () => { setFound(undefined); start.reset(); };

  if (found) {
    return (
      <div className="mx-auto w-full max-w-lg p-4 sm:p-6">
        <p className="text-sm text-muted">{deskLabel}</p>
        <h1 className="text-xl font-semibold">{found.title}</h1>
        <p className="mt-1 mb-4 text-muted">Check these are your details before you start. Your time starts as soon as you confirm.</p>
        <ul className="space-y-3">
          {found.matches.map((match) => (
            <li key={match.studentId}>
              <Card className="p-4">
                <p className="text-lg font-semibold">{match.name}</p>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
                  <dt className="text-muted">Class</dt><dd>{match.className}</dd>
                  <dt className="text-muted">Nurtura ID</dt><dd className="tabular-nums">{match.nurturaId}</dd>
                </dl>
                <Button className="mt-4 min-h-12 w-full" busy={start.isPending && start.variables?.studentId === match.studentId} disabled={start.isPending} onClick={() => startExam(match.studentId)}>
                  Yes, this is me — start my exam
                </Button>
              </Card>
            </li>
          ))}
        </ul>
        <div className="mt-3"><ErrorNote error={start.error} /></div>
        <Button variant="secondary" className="mt-4 min-h-12 w-full" disabled={start.isPending} onClick={notMe}>Not me</Button>
      </div>
    );
  }
  return (
    <form onSubmit={findMe} className="m-auto w-full max-w-md space-y-4 p-4 sm:p-6">
      <div>
        <p className="text-sm text-muted">{deskLabel}</p>
        <h1 className="text-xl font-semibold">Start your exam</h1>
        <p className="mt-1 text-muted">Type the exam password your invigilator gives you, and your name as the school has it.</p>
      </div>
      <Field label="Exam password">{(id) => <Input id={id} className="min-h-12 text-lg" autoComplete="off" autoCapitalize="characters" spellCheck={false} required value={password} onChange={(event) => setPassword(event.target.value)} />}</Field>
      <Field label="Your full name">{(id) => <Input id={id} className="min-h-12 text-lg" autoComplete="off" spellCheck={false} required value={fullName} onChange={(event) => setFullName(event.target.value)} />}</Field>
      <ErrorNote error={signIn.error} />
      <Button type="submit" className="min-h-12 w-full text-base" busy={signIn.isPending}>Continue</Button>
    </form>
  );
}

/** Read-only review. Shows the answer key and explanations only when the paper's review detail sent them. */
function DeskReview({ screen, serverNow }: { screen: ReviewScreen; serverNow: number }) {
  return (
    <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">{screen.candidate.name} · Review (read-only)</p>
          <h1 className="text-xl font-semibold">{screen.title}</h1>
        </div>
        <div className="text-right">
          <p className="text-3xl font-semibold tabular-nums">{screen.score} / {screen.total} marks{screen.toBeMarked > 0 && <span className="text-base font-normal text-muted"> so far</span>}</p>
          <p className="text-sm text-muted">Review closes in <span className="tabular-nums">{formatMinutesSeconds(Date.parse(screen.closesAt) - serverNow)}</span></p>
        </div>
      </header>
      {screen.toBeMarked > 0 && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {screen.toBeMarked} written answer{screen.toBeMarked === 1 ? '' : 's'} will be marked by your teacher.
        </p>
      )}
      <ol className="space-y-4">
        {screen.items.map((item, itemIndex) => <ReviewItem key={item.id} item={item} questionNumber={itemIndex + 1} />)}
      </ol>
    </div>
  );
}

function ReviewItem({ item, questionNumber }: { item: ReviewScreen['items'][number]; questionNumber: number }) {
  const toBeMarked = item.awarded === null;
  const correct = item.awarded === item.marks;
  return (
    <li className="rounded-xl border border-line bg-white p-4 text-sm">
      <p className="mb-2 flex items-center justify-between gap-3 text-muted">
        <span className="flex items-center gap-1.5 font-medium text-ink">
          {toBeMarked ? <CircleDashed className="size-5 text-amber-600" aria-hidden /> : correct ? <CheckCircle2 className="size-5 text-emerald-600" aria-hidden /> : <XCircle className="size-5 text-red-600" aria-hidden />}
          Question {questionNumber}
        </span>
        <span>{toBeMarked ? 'To be marked' : `${item.awarded} / ${marksLabel(item.marks)}`}</span>
      </p>
      {item.image && <img src={item.image} alt={`Figure for question ${questionNumber}`} className="mb-3 max-h-64 max-w-full rounded-lg border border-line" />}
      <p className="mb-3 text-base"><RichText source={item.stem} /></p>

      {item.kind === 'objective' && (
        <ul className="grid gap-1 sm:grid-cols-2">
          {item.options.map((option, optionIndex) => (
            <li key={optionIndex} className={clsx('rounded-lg px-2 py-1', optionIndex === item.chosen && 'ring-1 ring-slate-400', 'answer' in item && optionIndex === item.answer && 'bg-emerald-50 font-medium text-emerald-900')}>
              {optionLetter(optionIndex)}. <RichText source={option} />
              {optionIndex === item.chosen && ' (your answer)'}
              {'answer' in item && optionIndex === item.answer && ' (correct answer)'}
            </li>
          ))}
          {item.chosen === null && <li className="text-muted">You did not answer.</li>}
        </ul>
      )}

      {item.kind === 'gap' && (
        <ol className="space-y-1">
          {Array.from(item.stem.matchAll(BLANK), (_, blankIndex) => {
            const given = Array.isArray(item.chosen) ? item.chosen[blankIndex]?.trim() : '';
            return (
              <li key={blankIndex}>
                Blank {blankIndex + 1}: <span className="font-medium">{given || <span className="text-muted">no answer</span>}</span>
                {'gapAnswers' in item && item.gapAnswers?.[blankIndex] !== undefined && <span className="text-emerald-800"> · correct answer: {item.gapAnswers[blankIndex]}</span>}
              </li>
            );
          })}
        </ol>
      )}

      {item.kind === 'theory' && (
        typeof item.chosen === 'string' && item.chosen.trim()
          ? <p className="rounded-lg bg-canvas p-3 whitespace-pre-wrap">{item.chosen}</p>
          : <p className="text-muted">You did not answer.</p>
      )}

      {'explanation' in item && item.explanation && <p className="mt-3 text-muted"><RichText source={item.explanation} /></p>}
    </li>
  );
}
