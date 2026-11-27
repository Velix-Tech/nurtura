import clsx from 'clsx';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DatePicker } from '../../components/DatePicker';
import { RichText } from '../../components/RichText';
import { SortHeader, useSort } from '../../components/sorting';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, InfoTip, Input, Loading, Modal, Select, Table, Textarea, type Tone } from '../../components/ui';
import { useLookups } from '../../data/lookups';
import { useApprovePaper, useClassGroups, useExamClock, useExamDevices, usePapers, useQuestionBank, useReturnPaper, useSavePaper, useScheduleSitting, useStudents, useSubmitPaper } from '../../data/queries';
import type { ExamPaper, PaperStatus, Persona, ReviewDetail } from '../../data/types';
import { can } from '../../domain/access';
import { PASSWORD_PATTERN } from '../../domain/cbt';
import { DEMO_TODAY, formatTime } from '../../domain/dates';

type PaperRow = ExamPaper & { questionCount: number; totalMarks: number };

const STATUS: Record<PaperStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' }, submitted: { label: 'Waiting for approval', tone: 'warn' }, returned: { label: 'Returned', tone: 'bad' }, approved: { label: 'Approved', tone: 'ok' },
};
const COLUMN_LABEL = { ca1: '1st CA', ca2: '2nd CA', exam: 'Exam' } as const;
const REVIEW_DETAIL: Record<ReviewDetail, string> = {
  score_only: 'Score only', per_question_correctness: 'Right or wrong per question', correct_answers_and_explanations: 'Correct answers and explanations',
};
const KIND_LABEL = { objective: 'Objective', gap: 'Fill the gap', theory: 'Theory' } as const;
const HINTS = {
  countsTowards: 'After marking, the teacher can send each candidate’s score, scaled to that column’s maximum, into the Results page. ExamPrep practice never counts.',
  review: 'After the whole sitting closes, candidates can look back over their paper at the desk for this long.',
  lateEntry: 'How long after the start a candidate may still sign in at a desk. Everyone still gets the full duration.',
  hardClose: 'Start + late entry + duration. Every attempt ends by then, whatever extra time is given.',
};
/** Demo times are Lagos time, like the rest of the app. */
const lagosIso = (date: string, time: string) => `${date}T${time}:00+01:00`;

export function PapersTab({ persona, scope }: { persona: Persona; scope: string | null }) {
  const staffId = persona.staffId ?? persona.id;
  const papers = usePapers(staffId);
  const lookups = useLookups();
  const approve = useApprovePaper();
  const [editing, setEditing] = useState<PaperRow | 'new' | null>(null);
  const [returning, setReturning] = useState<PaperRow | null>(null);
  const [scheduling, setScheduling] = useState<PaperRow | null>(null);
  const inScope = (papers.data ?? []).filter((paper) => !scope || lookups.classGroup(paper.classGroupId)?.campusId === scope);
  const paperSort = useSort(inScope, {
    title: (paper) => paper.title,
    className: (paper) => lookups.className(paper.classGroupId),
    subject: (paper) => paper.subject,
    questions: (paper) => paper.questionCount,
    marks: (paper) => paper.totalMarks,
    duration: (paper) => paper.durationMinutes,
    status: (paper) => STATUS[paper.status].label,
  }, { key: 'status', direction: 'desc' });
  if (papers.isLoading || !lookups.ready) return <Loading variant="inline" />;
  if (papers.error) return <ErrorNote error={papers.error} />;
  const mayEdit = (paper: PaperRow) => (paper.status === 'draft' || paper.status === 'returned') && (paper.authorId === staffId || can(persona, 'exam.approve'));

  return (
    <Card>
      <CardHeader
        title="Papers"
        subtitle="Teachers draft papers from the question bank. A head or the VP (academics) approves them, which locks them; then the exam officer schedules them."
        action={can(persona, 'exam.author') && <Button onClick={() => setEditing('new')}><Plus className="size-4" aria-hidden /> New paper</Button>}
      />
      <ErrorNote error={approve.error} />
      {inScope.length === 0 ? <EmptyState title="No papers yet" /> : (
        <Table>
          <thead>
            <tr>
              <SortHeader {...paperSort.header('title')}>Paper</SortHeader>
              <SortHeader {...paperSort.header('className')} className="hidden md:table-cell">Class</SortHeader>
              <SortHeader {...paperSort.header('subject')} className="hidden xl:table-cell">Subject</SortHeader>
              <SortHeader {...paperSort.header('questions')} className="hidden sm:table-cell">Questions</SortHeader>
              <SortHeader {...paperSort.header('marks')} className="hidden sm:table-cell">Marks</SortHeader>
              <SortHeader {...paperSort.header('duration')} className="hidden xl:table-cell">Duration</SortHeader>
              <SortHeader {...paperSort.header('status')}>Status</SortHeader>
            </tr>
          </thead>
          <tbody>
            {paperSort.sorted.map((paper) => (
              <tr key={paper.id}>
                <td>
                  <p className="font-medium">{paper.title}</p>
                  <p className="text-xs text-muted">
                    <span className="md:hidden">{lookups.className(paper.classGroupId)} · </span>
                    {paper.kind === 'examprep' ? `${paper.board ?? ''} ExamPrep` : paper.countsTowards ? `School exam · counts towards ${COLUMN_LABEL[paper.countsTowards]}` : 'School exam'}
                    {' · '}{lookups.staffName(paper.authorId)}
                  </p>
                </td>
                <td className="hidden md:table-cell">{lookups.className(paper.classGroupId)}</td>
                <td className="hidden xl:table-cell">{paper.subject}</td>
                <td className="hidden tabular-nums sm:table-cell">{paper.questionCount}</td>
                <td className="hidden tabular-nums sm:table-cell">{paper.totalMarks}</td>
                <td className="hidden tabular-nums xl:table-cell">{paper.durationMinutes} min</td>
                <td>
                  <Badge tone={STATUS[paper.status].tone}>{STATUS[paper.status].label}</Badge>
                  {paper.status === 'returned' && paper.returnNote && <p className="mt-1 max-w-56 text-xs text-bad">“{paper.returnNote}”</p>}
                  <span className="mt-2 flex flex-wrap gap-1 empty:hidden">
                    {mayEdit(paper) && <Button variant="ghost" onClick={() => setEditing(paper)}>Edit</Button>}
                    {paper.status === 'submitted' && can(persona, 'exam.approve') && (
                      <>
                        <Button variant="secondary" busy={approve.isPending && approve.variables?.id === paper.id} onClick={() => approve.mutate({ id: paper.id, actorId: staffId })}>Approve</Button>
                        <Button variant="ghost" onClick={() => setReturning(paper)}>Return</Button>
                      </>
                    )}
                    {paper.status === 'approved' && can(persona, 'exam.schedule') && <Button variant="secondary" onClick={() => setScheduling(paper)}>Schedule</Button>}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && <PaperBuilder paper={editing === 'new' ? null : editing} staffId={staffId} scope={scope} onClose={() => setEditing(null)} />}
      {returning && <ReturnModal paper={returning} staffId={staffId} onClose={() => setReturning(null)} />}
      {scheduling && <ScheduleModal paper={scheduling} staffId={staffId} onClose={() => setScheduling(null)} />}
    </Card>
  );
}

function PaperBuilder({ paper, staffId, scope, onClose }: { paper: PaperRow | null; staffId: string; scope: string | null; onClose: () => void }) {
  const classes = useClassGroups(scope);
  const save = useSavePaper();
  const submit = useSubmitPaper();
  const [title, setTitle] = useState(paper?.title ?? '');
  const [classGroupId, setClassGroupId] = useState(paper?.classGroupId ?? '');
  const [subject, setSubject] = useState(paper?.subject ?? '');
  const [kind, setKind] = useState<ExamPaper['kind']>(paper?.kind ?? 'school_exam');
  const [board, setBoard] = useState<NonNullable<ExamPaper['board']>>(paper?.board ?? 'WAEC');
  const [countsTowards, setCountsTowards] = useState<string>(paper?.countsTowards ?? 'none');
  const [duration, setDuration] = useState(String(paper?.durationMinutes ?? 30));
  const [shuffle, setShuffle] = useState(paper?.shuffle ?? true);
  const [reviewEnabled, setReviewEnabled] = useState(paper?.review.enabled ?? false);
  const [reviewMinutes, setReviewMinutes] = useState(String(paper?.review.durationMinutes || 10));
  const [reviewDetail, setReviewDetail] = useState<ReviewDetail>(paper?.review.detail ?? 'score_only');
  const [questionIds, setQuestionIds] = useState<string[]>(paper?.questionIds ?? []);
  const [allLevels, setAllLevels] = useState(false);
  const bank = useQuestionBank(staffId, subject || undefined);
  const classGroup = classes.data?.find((candidate) => candidate.id === classGroupId);
  const shownQuestions = subject ? (bank.data ?? []).filter((question) => question.subject === subject && (allLevels || !classGroup || question.level === classGroup.level || questionIds.includes(question.id))) : [];
  const chosen = (bank.data ?? []).filter((question) => questionIds.includes(question.id));
  const busy = save.isPending || submit.isPending;

  const chooseClass = (id: string) => {
    setClassGroupId(id);
    if (!classes.data?.find((candidate) => candidate.id === id)?.subjects.includes(subject)) chooseSubject('');
  };
  const chooseSubject = (next: string) => {
    if (next !== subject) setQuestionIds([]);
    setSubject(next);
  };
  const toggleQuestion = (id: string) => setQuestionIds((current) => (current.includes(id) ? current.filter((questionId) => questionId !== id) : [...current, id]));
  const saveDraft = async (thenSubmit: boolean) => {
    const id = await save.mutateAsync({
      paper: {
        id: paper?.id, title, classGroupId, subject, kind, questionIds, durationMinutes: Number(duration), shuffle,
        review: { enabled: reviewEnabled, durationMinutes: reviewEnabled ? Number(reviewMinutes) : 0, detail: reviewDetail },
        ...(kind === 'examprep' ? { board } : countsTowards !== 'none' ? { countsTowards: countsTowards as NonNullable<ExamPaper['countsTowards']> } : {}),
      },
      actorId: staffId,
    });
    if (thenSubmit) await submit.mutateAsync({ id, actorId: staffId });
    onClose();
  };

  return (
    <Modal open size="xl" title={paper ? `Edit ${paper.title}` : 'New paper'} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="secondary" busy={save.isPending && !submit.isPending} disabled={busy} onClick={() => void saveDraft(false).catch(() => {})}>Save draft</Button>
        <Button busy={submit.isPending} disabled={busy} onClick={() => void saveDraft(true).catch(() => {})}>Submit for approval</Button>
      </>}>
      {paper?.status === 'returned' && paper.returnNote && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-bad">Returned: “{paper.returnNote}”</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Title">{(id) => <Input id={id} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Basic Science second CA test" />}</Field></div>
        <Field label="Class">{(id) => <Select id={id} value={classGroupId} onValueChange={chooseClass} placeholder="Choose a class" options={(classes.data ?? []).map((candidate) => ({ value: candidate.id, label: candidate.displayName }))} />}</Field>
        <Field label="Subject">{(id) => <Select id={id} value={subject} onValueChange={chooseSubject} placeholder={classGroup ? 'Choose a subject' : 'Choose the class first'} disabled={!classGroup} options={(classGroup?.subjects ?? []).map((name) => ({ value: name, label: name }))} />}</Field>
        <Field label="Kind">{(id) => <Select id={id} value={kind} onValueChange={(value) => setKind(value as ExamPaper['kind'])} options={[{ value: 'school_exam', label: 'School exam' }, { value: 'examprep', label: 'ExamPrep (WAEC, NECO, JAMB practice)' }]} />}</Field>
        {kind === 'examprep' ? (
          <Field label="Board">{(id) => <Select id={id} value={board} onValueChange={(value) => setBoard(value as NonNullable<ExamPaper['board']>)} options={['WAEC', 'NECO', 'JAMB'].map((name) => ({ value: name, label: name }))} />}</Field>
        ) : (
          <div className="space-y-1.5">
            <span className="flex items-center gap-1 text-sm font-medium">Counts towards <InfoTip label="About counts towards">{HINTS.countsTowards}</InfoTip></span>
            <Select label="Counts towards" value={countsTowards} onValueChange={setCountsTowards} options={[{ value: 'none', label: 'Nothing (practice only)' }, ...Object.entries(COLUMN_LABEL).map(([value, label]) => ({ value, label }))]} />
          </div>
        )}
        <Field label="Duration (minutes)">{(id) => <Input id={id} inputMode="numeric" value={duration} onChange={(event) => setDuration(event.target.value)} />}</Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={shuffle} onChange={(event) => setShuffle(event.target.checked)} /> Shuffle question order for each candidate</label>
      </div>
      <fieldset className="space-y-3 rounded-lg border border-line p-4">
        <legend className="flex items-center gap-1 px-1 text-sm font-medium">Review after the sitting <InfoTip label="About review">{HINTS.review}</InfoTip></legend>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={reviewEnabled} onChange={(event) => setReviewEnabled(event.target.checked)} /> Let candidates review their paper</label>
        {reviewEnabled && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Review time (minutes)">{(id) => <Input id={id} inputMode="numeric" value={reviewMinutes} onChange={(event) => setReviewMinutes(event.target.value)} />}</Field>
            <Field label="What they see">{(id) => <Select id={id} value={reviewDetail} onValueChange={(value) => setReviewDetail(value as ReviewDetail)} options={Object.entries(REVIEW_DETAIL).map(([value, label]) => ({ value, label }))} />}</Field>
          </div>
        )}
      </fieldset>
      <section aria-labelledby="question-picker-heading" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="question-picker-heading" className="text-sm font-medium">Questions <span className="font-normal text-muted">· {chosen.length} chosen · {chosen.reduce((total, question) => total + question.marks, 0)} marks</span></h3>
          {classGroup && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={allLevels} onChange={(event) => setAllLevels(event.target.checked)} /> Show all levels, not just {classGroup.level}</label>}
        </div>
        {!subject ? <p className="text-sm text-muted">Choose the class and subject to pick questions from the bank.</p> : bank.isLoading ? <Loading variant="inline" /> : shownQuestions.length === 0 ? <p className="text-sm text-muted">No {subject} questions for this level in the bank yet. Add them in the Question bank tab.</p> : (
          <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-lg border border-line">
            {shownQuestions.map((question) => (
              <li key={question.id}>
                <label className={clsx('flex cursor-pointer items-start gap-3 px-3 py-2.5 text-sm hover:bg-canvas', questionIds.includes(question.id) && 'bg-brand-50/50')}>
                  <input type="checkbox" className="mt-1 size-4 shrink-0 accent-brand-700" checked={questionIds.includes(question.id)} onChange={() => toggleQuestion(question.id)} />
                  <span className="min-w-0">
                    <span className="mb-1 flex flex-wrap gap-1.5 text-xs text-muted"><Badge tone={question.kind === 'theory' ? 'brand' : question.kind === 'gap' ? 'info' : 'neutral'}>{KIND_LABEL[question.kind]}</Badge>{question.marks} mark{question.marks === 1 ? '' : 's'} · {question.topic} · {question.level}</span>
                    <RichText source={question.stem} />
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>
      <ErrorNote error={save.error ?? submit.error} />
    </Modal>
  );
}

function ReturnModal({ paper, staffId, onClose }: { paper: PaperRow; staffId: string; onClose: () => void }) {
  const returnPaper = useReturnPaper();
  const [note, setNote] = useState('');
  return (
    <Modal open title={`Return ${paper.title}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={returnPaper.isPending} onClick={() => returnPaper.mutate({ id: paper.id, note, actorId: staffId }, { onSuccess: onClose })}>Return to author</Button></>}>
      <Field label="What should the author change?">{(id) => <Textarea id={id} rows={3} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      <ErrorNote error={returnPaper.error} />
    </Modal>
  );
}

function suggestPassword(subject: string) {
  const words = subject.toUpperCase().replace(/[^A-Z ]/g, '').split(' ').filter(Boolean);
  const prefix = words.length > 1 ? words[0]![0]! + words.at(-1)!.slice(0, 3) : (words[0] ?? 'EXAM').slice(0, 4);
  return `${prefix}-${String(Math.floor(1000 + Math.random() * 9000))}`;
}

function ScheduleModal({ paper, staffId, onClose }: { paper: PaperRow; staffId: string; onClose: () => void }) {
  const lookups = useLookups();
  const classGroup = lookups.classGroup(paper.classGroupId);
  const students = useStudents({ classGroupId: paper.classGroupId });
  const desks = useExamDevices(classGroup?.campusId ?? null);
  const schedule = useScheduleSitting();
  const [date, setDate] = useState(DEMO_TODAY);
  const [time, setTime] = useState('12:00');
  // Start from the exam clock: the next half hour at least 30 minutes away (Lagos time, UTC+1), until the scheduler picks a time.
  const clock = useExamClock();
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!clock.data || touched) return;
    const halfHour = 30 * 60_000;
    const suggested = new Date(Math.ceil((Date.parse(clock.data.now) + 60 * 60_000 + halfHour) / halfHour) * halfHour).toISOString();
    setDate(suggested.slice(0, 10));
    setTime(suggested.slice(11, 16));
  }, [clock.data, touched]);
  const [entryMinutes, setEntryMinutes] = useState('10');
  const [password, setPassword] = useState('');
  const [picked, setPicked] = useState<string[] | null>(null);
  const everyone = (students.data ?? []).map((student) => student.id);
  const candidateIds = picked ?? everyone;
  const startMillis = Date.parse(lagosIso(date, time));
  const hardClose = Number.isNaN(startMillis) ? null : new Date(startMillis + (Number(entryMinutes) || 0) * 60_000 + paper.durationMinutes * 60_000).toISOString();
  const deskCount = desks.data?.length ?? 0;
  const toggle = (id: string) => setPicked(candidateIds.includes(id) ? candidateIds.filter((candidateId) => candidateId !== id) : [...candidateIds, id]);

  return (
    <Modal open size="lg" title={`Schedule ${paper.title}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={schedule.isPending} onClick={() => schedule.mutate({ sitting: { paperId: paper.id, start: lagosIso(date, time), entryMinutes: Number(entryMinutes), password, candidateIds }, actorId: staffId }, { onSuccess: onClose })}>Schedule</Button></>}>
      <p className="text-sm text-muted">{lookups.className(paper.classGroupId)} · {paper.questionCount} questions · {paper.totalMarks} marks · {paper.durationMinutes} min</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Date">{(id) => <DatePicker id={id} value={date} min={DEMO_TODAY} onChange={(value) => { setTouched(true); setDate(value); }} />}</Field>
        <Field label="Start time">{(id) => <Input id={id} type="time" value={time} onChange={(event) => { setTouched(true); setTime(event.target.value); }} />}</Field>
        <div className="space-y-1.5">
          <label htmlFor="late-entry" className="flex items-center gap-1 text-sm font-medium">Late entry (minutes) <InfoTip label="About late entry">{HINTS.lateEntry}</InfoTip></label>
          <Input id="late-entry" inputMode="numeric" value={entryMinutes} onChange={(event) => setEntryMinutes(event.target.value)} />
        </div>
      </div>
      {hardClose && <p className="flex items-center gap-1 text-sm">Hard close at <span className="font-semibold tabular-nums">{formatTime(hardClose)}</span> <InfoTip label="About hard close">{HINTS.hardClose}</InfoTip></p>}
      <div className="space-y-1.5">
        <label htmlFor="exam-password" className="block text-sm font-medium">Exam password</label>
        <div className="flex gap-2">
          <Input id="exam-password" value={password} onChange={(event) => setPassword(event.target.value.toUpperCase())} placeholder="e.g. BSCI-4821" autoComplete="off" className="font-mono" />
          <Button variant="secondary" onClick={() => setPassword(suggestPassword(paper.subject))}>Suggest</Button>
        </div>
        <p className="text-xs text-muted">6 to 20 letters, digits or hyphens. Only invigilators see it; they read it out at the start, and candidates type it at their desk with their name.</p>
        {password && !PASSWORD_PATTERN.test(password) && <p className="text-xs text-bad">Use 6 to 20 letters, digits or hyphens.</p>}
      </div>
      <fieldset className="space-y-2">
        <legend className="flex w-full flex-wrap items-center justify-between gap-2 text-sm font-medium">
          <span>Candidates <span className="font-normal text-muted">· {candidateIds.length} of {everyone.length}</span></span>
          <span className="flex gap-1">
            <Button variant="ghost" className="min-h-8 px-2" onClick={() => setPicked(everyone)}>Tick all</Button>
            <Button variant="ghost" className="min-h-8 px-2" onClick={() => setPicked([])}>Untick all</Button>
          </span>
        </legend>
        {students.isLoading ? <Loading variant="inline" /> : (
          <ul className="grid max-h-56 gap-x-4 overflow-y-auto rounded-lg border border-line p-3 sm:grid-cols-2">
            {(students.data ?? []).map((student) => (
              <li key={student.id}><label className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={candidateIds.includes(student.id)} onChange={() => toggle(student.id)} /> {student.firstName} {student.lastName}</label></li>
            ))}
          </ul>
        )}
        {desks.data && candidateIds.length > deskCount && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-warn">{candidateIds.length} candidates but only {deskCount} registered desk{deskCount === 1 ? '' : 's'} on this campus. Register more desks, or split the class across two sittings.</p>}
      </fieldset>
      <ErrorNote error={schedule.error} />
    </Modal>
  );
}
