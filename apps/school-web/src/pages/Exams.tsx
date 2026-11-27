import { Link, useParams } from '@tanstack/react-router';
import clsx from 'clsx';
import { Clock, Eye, EyeOff, FastForward, KeyRound, MonitorSmartphone, PenLine, Send } from 'lucide-react';
import { useState } from 'react';
import { RichText } from '../components/RichText';
import { SortHeader, useSort } from '../components/sorting';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, InfoTip, Input, Loading, Modal, PageHeader, Select, Stat, Table, Textarea, type Tone } from '../components/ui';
import type { api } from '../data/api';
import { useLookups } from '../data/lookups';
import {
  useAdvanceExamClock, useAwardMark, useCancelSitting, useCloseSitting, useExamDevices, useExtendAttempt, useHallServers, useMarkingSheet, useParentExamResults, useRegisterDevice, useReleaseResults,
  useSendSittingToResults, useSetHallInternet, useSetSittingMode, useSittingConsole, useSittingResults, useSittings, useStudentExamResults, useStudents, useSyncHallClock, useSyncHallServer, useVoidAttempt,
} from '../data/queries';
import type { AttemptState, Persona } from '../data/types';
import { can } from '../domain/access';
import { formatDate, formatTime } from '../domain/dates';
import { usePersona, useSession } from '../session';
import { PapersTab } from './exams/Papers';
import { QuestionBank } from './exams/QuestionBank';

const STATE: Record<AttemptState, { label: string; tone: Tone }> = {
  not_started: { label: 'Not started', tone: 'neutral' }, in_progress: { label: 'Writing', tone: 'info' }, submitted: { label: 'Submitted', tone: 'ok' },
  awaiting_review: { label: 'Finished: waiting', tone: 'ok' }, in_review: { label: 'In review', tone: 'brand' }, closed: { label: 'Closed', tone: 'neutral' },
};
const formatCountdown = (msLeft: number) => { const totalSeconds = Math.max(0, Math.round(msLeft / 1000)); return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`; };
// Higher first on the first click: writing candidates lead, absent ones trail.
const STATE_PRIORITY: Record<AttemptState, number> = { in_progress: 5, in_review: 4, awaiting_review: 3, submitted: 2, closed: 1, not_started: 0 };
const HINTS = {
  desk: 'The registered desk where the candidate signed in.',
  timeLeft: 'While writing: time until the candidate’s deadline on the server clock, including any extra time and never past the sitting’s hard close. During review: time left to look over their answers.',
};
const asPercent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

export function ExamsPage() {
  const persona = usePersona();
  if (persona.role === 'parent') return <ParentResults persona={persona} />;
  if (persona.role === 'adult_student') return <OwnResults persona={persona} />;
  return <StaffExams persona={persona} />;
}

type ReleasedResult = Awaited<ReturnType<typeof api.studentExamResults>>[number];

function ResultCards({ results, nameOf }: { results: ReleasedResult[]; nameOf?: (studentId: string) => string }) {
  if (results.length === 0) return <EmptyState title="No released results yet" />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {results.map((result) => (
        <Card key={`${result.studentId}-${result.title}-${result.date}`} className="space-y-3 p-5">
          <div className="flex items-start justify-between gap-3">
            <div><p className="font-semibold">{nameOf ? `${nameOf(result.studentId)} · ` : ''}{result.title}</p><p className="text-sm text-muted">{result.subject}{result.board ? ` · ${result.board} practice` : ''} · {formatDate(result.date)}</p></div>
            <p className="text-2xl font-semibold tabular-nums" aria-label={`${result.score} out of ${result.total} marks`}>{result.score}/{result.total}</p>
          </div>
          <ul className="space-y-2 text-sm">
            {result.topics.map((topic) => (
              <li key={topic.topic}>
                <div className="mb-1 flex justify-between"><span>{topic.topic}</span><span className="tabular-nums text-muted">{topic.correct}/{topic.total} marks</span></div>
                <div className="h-2 rounded-full bg-canvas"><div className="h-full rounded-full bg-brand-600" style={{ width: `${asPercent(topic.correct, topic.total)}%` }} /></div>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

function ParentResults({ persona }: { persona: Persona }) {
  const results = useParentExamResults(persona.guardianId ?? '');
  const students = useStudents({});
  if (results.isLoading || students.isLoading) return <Loading />;
  const nameOf = (id: string) => students.data!.find((student) => student.id === id)?.firstName ?? 'Your child';
  return (
    <>
      <PageHeader title="Exam results" subtitle="Computer-based tests taken in school. You see marks and topics; question papers stay with the school." />
      <ResultCards results={results.data!} nameOf={nameOf} />
    </>
  );
}

function OwnResults({ persona }: { persona: Persona }) {
  const results = useStudentExamResults(persona.studentId ?? '');
  if (results.isLoading) return <Loading />;
  return (
    <>
      <PageHeader title="My exam results" subtitle="Computer-based tests and ExamPrep you took in school, once your teachers release the results." />
      <ErrorNote error={results.error} />
      <ResultCards results={results.data ?? []} />
    </>
  );
}

type ExamTab = 'sittings' | 'papers' | 'bank' | 'desks';

function StaffExams({ persona }: { persona: Persona }) {
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const sittings = useSittings(scope);
  const lookups = useLookups();
  const cancel = useCancelSitting();
  const [cancelling, setCancelling] = useState<string | null>(null);
  const tabs = ([
    ['sittings', 'Sittings', can(persona, 'exam.invigilate') || can(persona, 'exam.schedule')],
    ['papers', 'Papers', can(persona, 'exam.author') || can(persona, 'exam.approve') || can(persona, 'exam.schedule')],
    ['bank', 'Question bank', can(persona, 'exam.author')],
    ['desks', 'Desks and hall server', can(persona, 'exam.invigilate') || can(persona, 'exam.schedule')],
  ] as const).filter(([, , allowed]) => allowed);
  const [chosenTab, setTab] = useState<ExamTab>('sittings');
  const tab = tabs.some(([tabKey]) => tabKey === chosenTab) ? chosenTab : tabs[0]?.[0];
  if (sittings.isLoading || !lookups.ready) return <Loading />;
  const cancellingSitting = sittings.data!.find((sitting) => sitting.id === cancelling);
  return (
    <>
      <PageHeader title="Exams and ExamPrep" subtitle="Computer-based tests and WAEC, NECO and JAMB practice, taken in school only. Candidates sign in at a registered desk with the exam password and their name; the server keeps the time." />
      <div role="tablist" aria-label="Exam sections" className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
        {tabs.map(([tabKey, label]) => (
          <button key={tabKey} role="tab" aria-selected={tab === tabKey} onClick={() => setTab(tabKey)} className={clsx('min-h-10 shrink-0 rounded-lg px-4 text-sm font-medium', tab === tabKey ? 'bg-brand-700 text-white' : 'hover:bg-canvas')}>{label}</button>
        ))}
      </div>
      {tab === 'desks' ? <DesksTab persona={persona} scope={scope} /> : tab === 'papers' ? <PapersTab persona={persona} scope={scope} /> : tab === 'bank' ? <QuestionBank persona={persona} /> : tab === 'sittings' ? (
        sittings.data!.length === 0 ? <EmptyState title="No sittings on this campus">Schedule an approved paper from the Papers tab.</EmptyState> : (
          <div className="grid gap-4 md:grid-cols-2">
            {sittings.data!.map((sitting) => (
              <div key={sitting.id} className="rounded-xl border border-line bg-white hover:border-brand-200 hover:shadow-sm">
                <Link to="/exams/$sittingId" params={{ sittingId: sitting.id }} className="block p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div><p className="font-semibold">{sitting.paper.title}</p><p className="text-sm text-muted">{lookups.className(sitting.paper.classGroupId)} · {sitting.paper.questionCount} questions · {sitting.paper.durationMinutes} min</p></div>
                    <span className="flex gap-1">{sitting.mode === 'local' && <Badge tone="brand">Hall server</Badge>}<Badge tone={sitting.phase === 'open' ? 'info' : sitting.phase === 'closed' ? 'neutral' : 'warn'}>{sitting.phase === 'open' ? 'In progress' : sitting.phase === 'closed' ? 'Closed' : 'Scheduled'}</Badge></span>
                  </div>
                  <p className="mt-3 text-sm text-muted">{formatDate(sitting.scheduledStart, { weekday: 'short', day: 'numeric', month: 'short' })} {formatTime(sitting.scheduledStart)}–{formatTime(sitting.hardCloseAt)} · {sitting.started}/{sitting.candidateIds.length} signed in{sitting.inProgress ? ` · ${sitting.inProgress} writing` : ''}{sitting.paper.board ? ` · ${sitting.paper.board} practice` : ''}</p>
                </Link>
                {sitting.phase === 'scheduled' && can(persona, 'exam.schedule') && (
                  <div className="flex justify-end border-t border-line px-5 py-2"><Button variant="ghost" onClick={() => { cancel.reset(); setCancelling(sitting.id); }}>Cancel sitting</Button></div>
                )}
              </div>
            ))}
          </div>
        )
      ) : <EmptyState title="Nothing to show" />}
      {cancellingSitting && (
        <Modal open title="Cancel this sitting?" onClose={() => setCancelling(null)}
          footer={<><Button variant="secondary" onClick={() => setCancelling(null)}>Keep it</Button><Button variant="danger" busy={cancel.isPending} onClick={() => cancel.mutate({ sittingId: cancellingSitting.id, actorId: persona.staffId ?? persona.id }, { onSuccess: () => setCancelling(null) })}>Cancel sitting</Button></>}>
          <p className="text-sm">{cancellingSitting.paper.title} on {formatDate(cancellingSitting.scheduledStart, { weekday: 'long', day: 'numeric', month: 'short' })} at {formatTime(cancellingSitting.scheduledStart)} will be removed. The paper stays approved, so you can schedule it again.</p>
          <ErrorNote error={cancel.error} />
        </Modal>
      )}
    </>
  );
}

// Invigilator console ---------------------------------------------------------------------------------------

export function SittingConsolePage() {
  const { sittingId = '' } = useParams({ strict: false });
  const persona = usePersona();
  const lookups = useLookups();
  const by = persona.staffId ?? persona.id;
  const view = useSittingConsole(sittingId, by);
  const students = useStudents({});
  const devices = useExamDevices(null);
  const clock = useAdvanceExamClock();
  const close = useCloseSitting();
  const [acting, setActing] = useState<{ kind: 'extend' | 'void'; attemptId: string } | null>(null);
  const [passwordShown, setPasswordShown] = useState(false);
  const consoleNow = view.data ? Date.parse(view.data.now) : 0;
  const name = (id: string) => { const student = students.data?.find((candidate) => candidate.id === id); return student ? `${student.firstName} ${student.lastName}` : id; };
  const deskOf = (deviceId?: string) => (deviceId ? devices.data?.find((device) => device.id === deviceId) : undefined);
  const deskName = (deviceId?: string) => deskOf(deviceId)?.label.replace('CBT room, ', '');
  const candidateSort = useSort(view.data?.candidates ?? [], {
    listed: (candidate) => view.data?.sitting.candidateIds.indexOf(candidate.studentId),
    candidate: (candidate) => name(candidate.studentId),
    status: (candidate) => (candidate.attempt ? STATE_PRIORITY[candidate.attempt.state] : 0),
    desk: (candidate) => deskName(candidate.attempt?.deviceId),
    timeLeft: (candidate) => (candidate.attempt?.state === 'in_progress' ? Date.parse(candidate.attempt.deadlineAt!) - consoleNow : candidate.attempt?.state === 'in_review' ? Date.parse(candidate.attempt.reviewClosesAt!) - consoleNow : null),
    answered: (candidate) => candidate.attempt?.answered,
  }, { key: 'listed', direction: 'asc' });
  if (!can(persona, 'exam.invigilate') && !can(persona, 'exam.schedule')) return <ErrorNote error={new Error('Only invigilators and exam schedulers can open the exam console.')} />;
  if (view.isLoading || students.isLoading || devices.isLoading || !lookups.ready) return <Loading />;
  if (view.error) return <ErrorNote error={view.error} />;
  const sittingView = view.data!;
  const now = consoleNow;
  const closed = !!sittingView.sitting.closedAt || now >= Date.parse(sittingView.sitting.hardCloseAt);
  const writing = sittingView.candidates.filter((candidate) => candidate.attempt?.state === 'in_progress').length;
  const entryOpen = now >= Date.parse(sittingView.sitting.scheduledStart) && now <= Date.parse(sittingView.sitting.entryClosesAt) && !closed;

  return (
    <>
      <PageHeader title={sittingView.paper.title} subtitle={`${lookups.className(sittingView.paper.classGroupId)} · ${sittingView.paper.questionCount} questions · ${sittingView.paper.totalMarks} marks · ${sittingView.paper.durationMinutes} min · review ${sittingView.paper.review.enabled ? `${sittingView.paper.review.durationMinutes} min after the sitting closes` : 'off'}`} actions={<Link to="/exams" className="text-sm font-medium text-brand-700 hover:underline">All sittings</Link>} />
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm">
        <Clock className="size-4 text-muted" aria-hidden />
        <span>Server time <span className="font-semibold tabular-nums">{formatTime(sittingView.now)}</span></span>
        <span className="text-muted">· starts {formatTime(sittingView.sitting.scheduledStart)} · entry closes {formatTime(sittingView.sitting.entryClosesAt)} · hard close {formatTime(sittingView.sitting.hardCloseAt)}{sittingView.sitting.closedAt ? ` · closed ${formatTime(sittingView.sitting.closedAt)}` : ''}</span>
        <span className="ml-auto flex items-center gap-2 rounded-lg border border-dashed border-amber-400 bg-amber-50 px-2 py-1 text-xs text-amber-900">
          <FastForward className="size-3.5" aria-hidden /> Demo only: advance the exam clock
          {[5, 15].map((minutes) => <button key={minutes} className="rounded bg-white px-2 py-0.5 font-medium ring-1 ring-amber-300 hover:bg-amber-100" onClick={() => clock.mutate(minutes)}>+{minutes} min</button>)}
        </span>
      </div>
      {!closed && (
        <Card className="mb-6">
          <div className="flex flex-wrap items-center gap-4 px-5 py-4">
            <KeyRound className="size-6 text-brand-700" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted">Exam password</p>
              <p className="font-mono text-2xl font-semibold tracking-widest break-all sm:text-3xl" aria-live="polite">{passwordShown ? sittingView.sitting.password : '•'.repeat(sittingView.sitting.password.length)}</p>
              <p className="mt-1 text-sm text-muted">Read this out to candidates; they type it with their full name at their desk.</p>
            </div>
            <Button variant="secondary" aria-pressed={passwordShown} onClick={() => setPasswordShown(!passwordShown)}>{passwordShown ? <><EyeOff className="size-4" aria-hidden /> Hide</> : <><Eye className="size-4" aria-hidden /> Show</>}</Button>
          </div>
        </Card>
      )}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Candidates" value={sittingView.candidates.length} />
        <Stat label="Writing now" value={writing} tone={writing ? 'warn' : undefined} />
        <Stat label="Finished" value={sittingView.candidates.filter((candidate) => candidate.attempt && candidate.attempt.state !== 'in_progress').length} />
        <Stat label={closed ? 'Absent' : 'Not signed in'} value={sittingView.candidates.filter((candidate) => !candidate.attempt).length} hint={entryOpen ? 'Entry still open' : closed ? undefined : now < Date.parse(sittingView.sitting.scheduledStart) ? 'Not started yet' : 'Entry closed'} />
      </div>
      <Card>
        <CardHeader
          title="Candidates"
          subtitle="Candidates sign themselves in at a registered desk. Check identities in the room."
          action={!closed && <Button variant="secondary" busy={close.isPending} onClick={() => close.mutate({ sittingId, by })}>Close sitting</Button>}
        />
        <ErrorNote error={close.error} />
        <Table>
          <thead><tr><SortHeader {...candidateSort.header('candidate')}>Candidate</SortHeader><SortHeader {...candidateSort.header('status')}>Status</SortHeader><SortHeader {...candidateSort.header('desk')} className="hidden md:table-cell" hint={HINTS.desk}>Desk</SortHeader><SortHeader {...candidateSort.header('timeLeft')} hint={HINTS.timeLeft}>Time left</SortHeader><SortHeader {...candidateSort.header('answered')} className="hidden sm:table-cell">Answered</SortHeader><th className="relative"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {candidateSort.sorted.map((candidate) => {
              const attempt = candidate.attempt;
              const statusBadge = attempt ? STATE[attempt.state] : { label: closed ? 'Absent' : 'Not signed in', tone: 'neutral' as Tone };
              const deskToken = deskOf(attempt?.deviceId)?.token;
              return (
                <tr key={candidate.studentId}>
                  <td className="font-medium">{name(candidate.studentId)}</td>
                  <td><Badge tone={statusBadge.tone}>{attempt?.closeReason === 'voided' ? 'Voided' : statusBadge.label}</Badge>{attempt?.autoSubmitted && <span className="ml-1 text-xs text-muted">auto</span>}{attempt?.extensionSeconds ? <span className="ml-1 text-xs text-muted">+{attempt.extensionSeconds / 60} min</span> : null}</td>
                  <td className="hidden text-muted md:table-cell">{deskName(attempt?.deviceId) ?? '—'}</td>
                  <td className="tabular-nums">{attempt?.state === 'in_progress' ? formatCountdown(Date.parse(attempt.deadlineAt!) - now) : attempt?.state === 'in_review' ? `review ${formatCountdown(Date.parse(attempt.reviewClosesAt!) - now)}` : '—'}</td>
                  <td className="hidden tabular-nums sm:table-cell">{attempt ? `${attempt.answered}/${sittingView.paper.questionCount}` : '—'}</td>
                  <td className="text-right">
                    <span className="inline-flex flex-wrap justify-end gap-1">
                      {attempt && attempt.state !== 'closed' && deskToken && <Link to="/cbt" search={{ device: deskToken }} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50"><MonitorSmartphone className="size-4" aria-hidden />Screen</Link>}
                      {attempt?.state === 'in_progress' && <Button variant="ghost" onClick={() => setActing({ kind: 'extend', attemptId: attempt.id })}>Extend</Button>}
                      {attempt?.state === 'in_progress' && <Button variant="ghost" onClick={() => setActing({ kind: 'void', attemptId: attempt.id })}>Void</Button>}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
      {closed && <SittingResults sittingId={sittingId} name={name} by={by} />}
      <Card className="mt-6">
        <CardHeader title="Audit log" subtitle="Every sign-in, extension, void, submission, mark and closure" />
        <ul className="max-h-72 divide-y divide-line overflow-y-auto text-sm">
          {sittingView.audit.map((auditEntry, index) => <li key={index} className="px-5 py-2"><span className="tabular-nums text-muted">{formatTime(auditEntry.at)}</span> · {auditEntry.action.replace('.', ' ').replace('_', ' ')}{auditEntry.attemptId ? ` · ${name(sittingView.candidates.find((candidate) => candidate.attempt?.id === auditEntry.attemptId)?.studentId ?? '')}` : ''} · {auditEntry.actor === 'system' || auditEntry.actor === 'candidate' ? auditEntry.actor : lookups.staffName(auditEntry.actor)}{auditEntry.detail ? ` · ${auditEntry.detail}` : ''}</li>)}
        </ul>
      </Card>
      {acting && <ActModal {...acting} by={by} onClose={() => setActing(null)} />}
    </>
  );
}

function ActModal({ kind, attemptId, by, onClose }: { kind: 'extend' | 'void'; attemptId: string; by: string; onClose: () => void }) {
  const extend = useExtendAttempt();
  const voidIt = useVoidAttempt();
  const [minutes, setMinutes] = useState('5');
  const [reason, setReason] = useState('');
  const mutation = kind === 'extend' ? extend : voidIt;
  return (
    <Modal open title={kind === 'extend' ? 'Give extra time' : 'Void this attempt'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={kind === 'void' ? 'danger' : 'primary'} busy={mutation.isPending} onClick={() => (kind === 'extend' ? extend.mutate({ attemptId, minutes: Number(minutes), reason, by }, { onSuccess: onClose }) : voidIt.mutate({ attemptId, reason, by }, { onSuccess: onClose }))}>{kind === 'extend' ? 'Extend' : 'Void attempt'}</Button></>}>
      {kind === 'extend' && <Field label="Minutes" hint="Never beyond the sitting’s hard close">{(id) => <Input id={id} inputMode="numeric" value={minutes} onChange={(event) => setMinutes(event.target.value)} />}</Field>}
      <Field label="Reason (recorded in the audit log)">{(id) => <Textarea id={id} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />}</Field>
      {kind === 'void' && <p className="text-sm text-red-800">A voided attempt cannot be reopened. A retake needs a new sitting.</p>}
      <ErrorNote error={mutation.error} />
    </Modal>
  );
}

function SittingResults({ sittingId, name, by }: { sittingId: string; name: (id: string) => string; by: string }) {
  const results = useSittingResults(sittingId, true);
  const release = useReleaseResults();
  const send = useSendSittingToResults();
  const [marking, setMarking] = useState(false);
  const [confirmingSend, setConfirmingSend] = useState(false);
  const resultSort = useSort(results.data?.rows ?? [], {
    candidate: (row) => name(row.studentId),
    score: (row) => (row.status === 'sat' ? row.score : null),
  }, { key: 'score', direction: 'desc' });
  if (results.isLoading) return <Loading variant="inline" />;
  if (results.error) return <ErrorNote error={results.error} />;
  const summary = results.data!;
  const sat = summary.rows.filter((row) => row.status === 'sat');
  const average = sat.length ? Math.round(sat.reduce((total, row) => total + row.score!, 0) / sat.length * 10) / 10 : 0;
  const toMark = summary.rows.reduce((total, row) => total + row.toBeMarked, 0);
  const column = summary.countsTowards;
  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <CardHeader title="Results" subtitle={`${sat.length} sat · average ${average}/${summary.total} marks`} action={summary.released && <Badge tone="ok">Released to parents</Badge>} />
        <div className="space-y-3 border-b border-line px-5 py-4 text-sm">
          {summary.hasTheory && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={toMark ? 'text-warn' : 'text-ok'}>{toMark ? `${toMark} written answer${toMark === 1 ? '' : 's'} to mark` : 'All written answers are marked'}</span>
              <Button variant="secondary" onClick={() => setMarking(true)}><PenLine className="size-4" aria-hidden /> Mark theory</Button>
            </div>
          )}
          {!summary.hasTheory && <p className="text-muted">Objective and fill-the-gap answers are marked automatically.</p>}
          {!summary.released && (
            <div className="flex flex-wrap items-center gap-2">
              <Button busy={release.isPending} disabled={!summary.markingComplete} onClick={() => release.mutate({ sittingId, by })}>Release to parents</Button>
              {!summary.markingComplete && <span className="text-xs text-muted">Finish marking the written answers first.</span>}
            </div>
          )}
          {column && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" disabled={!summary.markingComplete} onClick={() => { send.reset(); setConfirmingSend(true); }}><Send className="size-4" aria-hidden /> Send to {column.label}</Button>
              <span className="text-xs text-muted">{summary.sentToResults ? `Sent on ${formatDate(summary.sentToResults.at)}` : !summary.markingComplete ? 'Available once marking is complete.' : `Writes each mark, scaled to ${column.max}, into the Results page.`}</span>
            </div>
          )}
          <ErrorNote error={release.error} />
        </div>
        <Table>
          <thead><tr><SortHeader {...resultSort.header('candidate')}>Candidate</SortHeader><SortHeader {...resultSort.header('score')} align="right">Marks</SortHeader></tr></thead>
          <tbody>{resultSort.sorted.map((row) => <tr key={row.studentId}><td>{name(row.studentId)}</td><td className="text-right tabular-nums">{row.status === 'sat' ? <>{row.score}/{summary.total}{row.toBeMarked > 0 && <span className="ml-2"><Badge tone="warn">{row.toBeMarked} to mark</Badge></span>}</> : <Badge>{row.status === 'absent' ? 'Absent' : 'Voided'}</Badge>}</td></tr>)}</tbody>
        </Table>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader title="By topic" subtitle="Where the class needs more practice" />
        <ul className="space-y-3 p-5 text-sm">
          {summary.topics.map((topic) => (
            <li key={topic.topic}>
              <div className="mb-1 flex justify-between"><span>{topic.topic}</span><span className="tabular-nums text-muted">{asPercent(topic.correct, topic.total)}%</span></div>
              <div className="h-2 rounded-full bg-canvas"><div className={clsx('h-full rounded-full', asPercent(topic.correct, topic.total) < 50 ? 'bg-amber-500' : 'bg-brand-600')} style={{ width: `${asPercent(topic.correct, topic.total)}%` }} /></div>
            </li>
          ))}
        </ul>
      </Card>
      {marking && <MarkingModal sittingId={sittingId} by={by} name={name} onClose={() => setMarking(false)} />}
      {confirmingSend && column && (
        <Modal open size="lg" title={`Send to ${column.label}?`} onClose={() => setConfirmingSend(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirmingSend(false)}>Cancel</Button><Button busy={send.isPending} onClick={() => send.mutate({ sittingId, actorId: by }, { onSuccess: () => setConfirmingSend(false) })}>Send {sat.length} score{sat.length === 1 ? '' : 's'}</Button></>}>
          <p className="text-sm">Each candidate’s mark out of {summary.total} is scaled to {column.max} and written into the {column.label} column on the Results page. This <strong>overwrites</strong> what is there now. Absent and voided candidates are left unchanged.</p>
          <Table>
            <thead><tr><th>Candidate</th><th className="text-right">Now</th><th className="text-right">New</th></tr></thead>
            <tbody>
              {sat.map((row) => (
                <tr key={row.studentId}>
                  <td>{name(row.studentId)}</td>
                  <td className="text-right tabular-nums text-muted">{row.columnNow ?? '—'}</td>
                  <td className={clsx('text-right font-medium tabular-nums', row.columnNext !== undefined && row.columnNext !== row.columnNow && 'text-brand-700')}>{row.columnNext ?? 'Not in class list'}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <ErrorNote error={send.error} />
        </Modal>
      )}
    </div>
  );
}

function MarkingModal({ sittingId, by, name, onClose }: { sittingId: string; by: string; name: (id: string) => string; onClose: () => void }) {
  const sheet = useMarkingSheet(sittingId, by, true);
  return (
    <Modal open size="xl" title={sheet.data ? `Mark: ${sheet.data.title}` : 'Mark written answers'} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      {sheet.isLoading ? <Loading variant="inline" /> : sheet.error ? <ErrorNote error={sheet.error} /> : (
        <>
          <p className="text-sm text-muted">Question by question across candidates. Give 0 to the maximum; halves are allowed. Each mark saves when you leave the box or press Enter.{sheet.data!.released && ' Results are released, so marks can no longer change.'}</p>
          {sheet.data!.questions.map((question, questionIndex) => (
            <section key={question.id} aria-labelledby={`marking-${question.id}`} className="space-y-3 rounded-lg border border-line p-4">
              <h3 id={`marking-${question.id}`} className="text-sm font-semibold">Written question {questionIndex + 1} <span className="font-normal text-muted">· {question.marks} marks</span></h3>
              <RichText source={question.stem} className="block" />
              {question.image && <img src={question.image} alt={`Figure for written question ${questionIndex + 1}`} className="max-h-56 rounded-lg border border-line" />}
              {question.markingGuide && <p className="rounded-lg bg-canvas px-3 py-2 text-sm"><span className="font-medium">Marking guide: </span>{question.markingGuide}</p>}
              {question.answers.length === 0 ? <p className="text-sm text-muted">No written answers to mark for this question. Blank answers score 0.</p> : (
                <ul className="divide-y divide-line">
                  {question.answers.map((answer) => (
                    <li key={answer.attemptId} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{name(answer.studentId)}</p>
                        <p className="mt-1 text-sm whitespace-pre-wrap">{answer.text}</p>
                      </div>
                      <MarkInput attemptId={answer.attemptId} questionId={question.id} max={question.marks} awarded={answer.awarded} by={by} disabled={sheet.data!.released} label={`Marks for ${name(answer.studentId)}, written question ${questionIndex + 1}`} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </>
      )}
    </Modal>
  );
}

function MarkInput({ attemptId, questionId, max, awarded, by, disabled, label }: { attemptId: string; questionId: string; max: number; awarded: number | null; by: string; disabled: boolean; label: string }) {
  const award = useAwardMark();
  const [value, setValue] = useState(awarded === null ? '' : String(awarded));
  const save = () => {
    if (value.trim() === '' || Number(value) === awarded) return;
    award.mutate({ attemptId, questionId, marks: Number(value), actorId: by });
  };
  return (
    <div className="w-full shrink-0 sm:w-40">
      <span className="flex items-center gap-2">
        <span className="w-24"><Input type="number" step={0.5} min={0} max={max} aria-label={label} value={value} disabled={disabled} className="tabular-nums"
          onChange={(event) => setValue(event.target.value)} onBlur={save} onKeyDown={(event) => { if (event.key === 'Enter') save(); }} /></span>
        <span className="shrink-0 text-sm text-muted">/ {max}</span>
      </span>
      <p className="mt-1 text-xs" aria-live="polite">
        {award.isPending ? <span className="text-muted">Saving…</span> : award.error ? <span className="text-bad">{award.error instanceof Error ? award.error.message : 'Not saved'}</span> : awarded !== null && Number(value) === awarded ? <span className="text-ok">Saved</span> : value === '' ? <span className="text-muted">Not marked</span> : null}
      </p>
    </div>
  );
}

// Desks -----------------------------------------------------------------------------------------------------------

function DesksTab({ persona, scope }: { persona: Persona; scope: string | null }) {
  return (
    <div className="space-y-6">
      <DesksCard persona={persona} scope={scope} />
      <HallServerTab persona={persona} scope={scope} />
    </div>
  );
}

function DesksCard({ persona, scope }: { persona: Persona; scope: string | null }) {
  const desks = useExamDevices(scope);
  const register = useRegisterDevice();
  const [label, setLabel] = useState('');
  const deskSort = useSort(desks.data ?? [], { label: (desk) => desk.label, registered: (desk) => desk.enrolledAt }, { key: 'registered', direction: 'asc' });
  const mayRegister = can(persona, 'exam.schedule') && !!scope;
  return (
    <Card>
      <CardHeader title="Desks" subtitle={<span className="inline-flex items-center gap-1">Computers registered for exams on this campus <InfoTip label="About desks">Only a registered desk can open the exam screen. Candidates sign in there with the exam password and their name, so no student logins are needed.</InfoTip></span>} />
      {mayRegister && (
        <form className="flex flex-wrap items-end gap-2 border-b border-line px-5 py-4" onSubmit={(event) => { event.preventDefault(); register.mutate({ label, campusId: scope!, actorId: persona.staffId ?? persona.id }, { onSuccess: () => setLabel('') }); }}>
          <div className="min-w-0 flex-1"><Field label="Register a desk">{(id) => <Input id={id} value={label} onChange={(event) => setLabel(event.target.value)} placeholder="e.g. CBT room, desk 17" />}</Field></div>
          <Button type="submit" busy={register.isPending}>Register</Button>
          <div className="basis-full"><ErrorNote error={register.error} /></div>
        </form>
      )}
      {desks.isLoading ? <Loading variant="inline" /> : desks.data!.length === 0 ? <EmptyState title="No desks registered on this campus" /> : (
        <div className="max-h-96 overflow-y-auto">
          <Table>
            <thead><tr><SortHeader {...deskSort.header('label')}>Desk</SortHeader><SortHeader {...deskSort.header('registered')} className="hidden sm:table-cell">Registered</SortHeader><th className="relative"><span className="sr-only">Desk screen</span></th></tr></thead>
            <tbody>
              {deskSort.sorted.map((desk) => (
                <tr key={desk.id}>
                  <td className="font-medium">{desk.label}</td>
                  <td className="hidden text-muted sm:table-cell">{formatDate(desk.enrolledAt)}</td>
                  <td className="text-right"><Link to="/cbt" search={{ device: desk.token }} className="inline-flex min-h-9 whitespace-nowrap items-center gap-1 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50"><MonitorSmartphone className="size-4" aria-hidden />Open desk screen</Link></td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </Card>
  );
}

// Exam-hall server (M23) ---------------------------------------------------------------------------------------------

function HallServerTab({ persona, scope }: { persona: Persona; scope: string | null }) {
  const servers = useHallServers(scope);
  const sittings = useSittings(scope);
  const clock = useSyncHallClock();
  const net = useSetHallInternet();
  const sync = useSyncHallServer();
  const mode = useSetSittingMode();
  const [uploaded, setUploaded] = useState<number | null>(null);
  if (servers.isLoading || sittings.isLoading) return <Loading />;
  if (servers.data!.length === 0) return <EmptyState title="No exam-hall server on this campus">BrightPath’s CBT room and its server are on the Ikeja campus.</EmptyState>;
  const error = clock.error ?? net.error ?? sync.error ?? mode.error;
  return (
    <div className="space-y-6">
      <p className="rounded-lg bg-canvas px-4 py-3 text-sm text-muted">When the internet is unreliable, a sitting can run on the CBT room’s own server. It applies the same rules: server time, desk sign-in, deadlines, closure and the review window after the whole sitting closes. Results upload when the connection returns, and can’t be released until they have.</p>
      {servers.data!.map((server) => (
        <Card key={server.id}>
          <CardHeader title={server.name} action={<Badge tone={server.internet === 'online' ? 'ok' : 'bad'}>{server.internet === 'online' ? 'Internet connected' : 'No internet'}</Badge>} />
          <dl className="grid gap-4 p-5 text-sm sm:grid-cols-3">
            <div><dt className="text-muted">Clock</dt><dd className="font-medium">{(server.clockOffsetMs / 1000).toFixed(1)} s from reference</dd></div>
            <div><dt className="text-muted">Last sync</dt><dd className="font-medium">{formatDate(server.lastSyncAt, { day: 'numeric', month: 'short' })} {formatTime(server.lastSyncAt)}</dd></div>
            <div><dt className="text-muted">Ready to run a sitting</dt><dd><Badge tone={server.readiness.ok ? 'ok' : 'warn'}>{server.readiness.ok ? 'Ready' : 'Not ready'}</Badge>{!server.readiness.ok && <span className="mt-1 block text-xs text-muted">{server.readiness.reason}</span>}</dd></div>
          </dl>
          <div className="flex flex-wrap gap-2 border-t border-line px-5 py-3">
            <Button variant="secondary" busy={clock.isPending} onClick={() => clock.mutate(server.id)}>Check clock</Button>
            <Button variant="secondary" busy={sync.isPending} onClick={() => sync.mutate(server.id, { onSuccess: setUploaded })}>Sync now</Button>
            <span className="ml-auto inline-flex items-center gap-2 rounded-lg border border-dashed border-amber-400 bg-amber-50 px-2 text-xs text-amber-900">Demo only <button className="rounded bg-white px-2 py-0.5 font-medium ring-1 ring-amber-300 disabled:opacity-60" disabled={net.isPending} onClick={() => net.mutate({ id: server.id, online: server.internet !== 'online' })}>{server.internet === 'online' ? 'Simulate an outage' : 'Restore internet'}</button></span>
          </div>
          {uploaded !== null && <p role="status" className="border-t border-line px-5 py-2 text-sm">Synced. {uploaded} sitting result{uploaded === 1 ? '' : 's'} uploaded.</p>}
        </Card>
      ))}
      <Card>
        <CardHeader title="Where each sitting runs" subtitle="Choose before the sitting opens" />
        <ul className="divide-y divide-line">
          {sittings.data!.map((sitting) => (
            <li key={sitting.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
              <span><span className="font-medium">{sitting.paper.title}</span> <span className="text-muted">· {formatDate(sitting.scheduledStart, { day: 'numeric', month: 'short' })} {formatTime(sitting.scheduledStart)}{sitting.mode === 'local' ? (sitting.syncedAt ? ' · results uploaded' : sitting.phase === 'closed' ? ' · waiting to upload' : '') : ''}</span></span>
              {sitting.phase === 'scheduled' ? (
                <span className="w-44"><Select size="sm" label="Runs on" value={sitting.mode ?? 'cloud'} disabled={mode.isPending && mode.variables?.sittingId === sitting.id} onValueChange={(value) => mode.mutate({ sittingId: sitting.id, mode: value as 'cloud' | 'local', by: persona.staffId ?? persona.id })} options={[{ value: 'cloud', label: 'Cloud (internet)' }, { value: 'local', label: 'Exam-hall server' }]} /></span>
              ) : <Badge>{sitting.mode === 'local' ? 'Exam-hall server' : 'Cloud'}</Badge>}
            </li>
          ))}
        </ul>
      </Card>
      <ErrorNote error={error} />
    </div>
  );
}
