import clsx from 'clsx';
import { useState } from 'react';
import { SortHeader, useSort } from '../components/sorting';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Stat, Table, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useLessonPlans, useReviewLessonPlan, useSaveLessonPlan, useStaff, useTeaching } from '../data/queries';
import type { LessonPlan, Persona } from '../data/types';
import { can } from '../domain/access';
import { addDays, DEMO_TODAY, formatDate } from '../domain/dates';
import { usePersona, useSession } from '../session';

const dayOfWeek = new Date(`${DEMO_TODAY}T12:00:00Z`).getUTCDay() || 7;
const THIS_WEEK = addDays(DEMO_TODAY, 1 - dayOfWeek);
const NEXT_WEEK = addDays(THIS_WEEK, 7);
const WEEKS = [
  { start: THIS_WEEK, label: 'This week' },
  { start: NEXT_WEEK, label: 'Next week' },
];
const weekLabel = (start: string) => `${formatDate(start, { day: 'numeric', month: 'short' })} – ${formatDate(addDays(start, 4), { day: 'numeric', month: 'short' })}`;

type Status = LessonPlan['status'] | 'missing';
const TONE: Record<Status, Tone> = { missing: 'warn', draft: 'neutral', submitted: 'info', approved: 'ok', returned: 'bad' };
// Higher first on the first click: plans that still need the teacher's work lead.
const PRIORITY: Record<Status, number> = { missing: 4, returned: 3, draft: 2, submitted: 1, approved: 0 };
const DONE_HINT = 'Plans submitted or approved for the week shown, out of the plans expected: one for each class and subject the teacher is assigned.';
const LABEL: Record<Status, string> = { missing: 'Not started', draft: 'Draft', submitted: 'Waiting for review', approved: 'Approved', returned: 'Returned for changes' };

export function LessonPlansPage() {
  const persona = usePersona();
  if (can(persona, 'lesson_plan.review')) return <ReviewerView persona={persona} />;
  if (can(persona, 'lesson_plan.submit')) return <TeacherView persona={persona} />;
  return <ErrorNote error={new Error('Lesson plans are for teachers and school leadership.')} />;
}

function WeekTabs({ week, onChange }: { week: string; onChange: (weekStart: string) => void }) {
  return (
    <div role="tablist" aria-label="Week" className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
      {WEEKS.map((weekOption) => (
        <button key={weekOption.start} role="tab" aria-selected={week === weekOption.start} onClick={() => onChange(weekOption.start)} className={clsx('min-h-10 shrink-0 rounded-lg px-4 text-sm font-medium', week === weekOption.start ? 'bg-brand-700 text-white' : 'hover:bg-canvas')}>
          {weekOption.label} <span className="font-normal opacity-80">· {weekLabel(weekOption.start)}</span>
        </button>
      ))}
    </div>
  );
}

function TeacherView({ persona }: { persona: Persona }) {
  const lookups = useLookups();
  const [week, setWeek] = useState(NEXT_WEEK);
  const plans = useLessonPlans({ staffId: persona.staffId });
  const [open, setOpen] = useState<{ classGroupId: string; subject: string } | null>(null);
  const rows = (persona.teaches ?? []).filter((teachingAssignment) => teachingAssignment.subject).map((teachingAssignment) => ({ classGroupId: teachingAssignment.classGroupId, subject: teachingAssignment.subject!, plan: (plans.data ?? []).find((plan) => plan.classGroupId === teachingAssignment.classGroupId && plan.subject === teachingAssignment.subject && plan.weekStarting === week) }));
  const status = (lessonPlan?: LessonPlan): Status => lessonPlan?.status ?? 'missing';
  const { sorted, header } = useSort(rows, {
    listed: (row) => rows.indexOf(row),
    class: (row) => lookups.className(row.classGroupId),
    subject: (row) => row.subject,
    status: (row) => PRIORITY[status(row.plan)],
  }, { key: 'listed', direction: 'asc' });
  if (plans.isLoading || !lookups.ready) return <Loading />;
  const outstanding = rows.filter((row) => ['missing', 'draft', 'returned'].includes(status(row.plan))).length;

  return (
    <>
      <PageHeader title="Lesson plans" subtitle="One plan a week for each class and subject you teach. Your head teacher or principal reviews it." />
      <WeekTabs week={week} onChange={setWeek} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Still to submit" value={outstanding} tone={outstanding ? 'warn' : 'ok'} hint={`of ${rows.length} for ${weekLabel(week)}`} />
        <Stat label="Waiting for review" value={rows.filter((row) => status(row.plan) === 'submitted').length} />
        <Stat label="Approved" value={rows.filter((row) => status(row.plan) === 'approved').length} />
      </div>
      <Card>
        <CardHeader title={`Plans for ${weekLabel(week)}`} />
        {rows.length === 0 ? <EmptyState title="You have no subjects assigned" /> : (
          <Table>
            <thead><tr><SortHeader {...header('class')}>Class</SortHeader><SortHeader {...header('subject')}>Subject</SortHeader><th className="hidden md:table-cell">Topic</th><SortHeader {...header('status')}>Status</SortHeader><th /></tr></thead>
            <tbody>
              {sorted.map((row) => {
                const planStatus = status(row.plan);
                return (
                  <tr key={`${row.classGroupId}|${row.subject}`}>
                    <td className="font-medium">{lookups.className(row.classGroupId).split(' – ')[0]}</td>
                    <td>{row.subject}</td>
                    <td className="hidden text-muted md:table-cell">{row.plan?.topic ?? '—'}</td>
                    <td><Badge tone={TONE[planStatus]}>{LABEL[planStatus]}</Badge></td>
                    <td className="text-right"><Button variant={planStatus === 'missing' || planStatus === 'returned' ? 'secondary' : 'ghost'} onClick={() => setOpen(row)}>{planStatus === 'missing' ? 'Write' : planStatus === 'draft' || planStatus === 'returned' ? 'Edit' : 'View'}</Button></td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      {open && <PlanEditor persona={persona} week={week} classGroupId={open.classGroupId} subject={open.subject} plan={plans.data!.find((plan) => plan.classGroupId === open.classGroupId && plan.subject === open.subject && plan.weekStarting === week)} onClose={() => setOpen(null)} />}
    </>
  );
}

const FIELDS = [
  { key: 'objectives', label: 'Objectives', hint: 'What pupils should know or be able to do by the end of the week' },
  { key: 'activities', label: 'Lesson activities', hint: 'Introduction, teaching, pupil activities and conclusion' },
  { key: 'resources', label: 'Teaching resources' },
  { key: 'evaluation', label: 'Evaluation', hint: 'How you will check understanding' },
] as const;

function PlanEditor({ persona, week, classGroupId, subject, plan, onClose }: { persona: Persona; week: string; classGroupId: string; subject: string; plan?: LessonPlan; onClose: () => void }) {
  const lookups = useLookups();
  const save = useSaveLessonPlan();
  const locked = plan?.status === 'submitted' || plan?.status === 'approved';
  const [form, setForm] = useState({ topic: plan?.topic ?? '', objectives: plan?.objectives ?? '', activities: plan?.activities ?? '', resources: plan?.resources ?? '', evaluation: plan?.evaluation ?? '' });
  const submit = (asSubmit: boolean) => save.mutate({ input: { staffId: persona.staffId!, classGroupId, subject, weekStarting: week, ...form }, submit: asSubmit }, { onSuccess: onClose });
  return (
    <Modal
      open
      size="lg"
      title={`${subject} · ${lookups.className(classGroupId).split(' – ')[0]} · ${weekLabel(week)}`}
      onClose={onClose}
      footer={locked ? <Button variant="secondary" onClick={onClose}>Close</Button> : <><Button variant="secondary" busy={save.isPending} onClick={() => submit(false)}>Save draft</Button><Button busy={save.isPending} onClick={() => submit(true)}>Submit for review</Button></>}
    >
      {plan?.status === 'returned' && plan.reviewNote && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900"><span className="font-medium">Returned by {lookups.staffName(plan.reviewedBy!)}:</span> {plan.reviewNote}</p>}
      {plan?.status === 'approved' && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">Approved by {lookups.staffName(plan.reviewedBy!)}{plan.reviewNote ? `: ${plan.reviewNote}` : ''}.</p>}
      {plan?.status === 'submitted' && <p className="rounded-lg bg-canvas px-3 py-2 text-sm">Submitted. It cannot be changed while it waits for review.</p>}
      <Field label="Topic">{(id) => <Input id={id} value={form.topic} disabled={locked} onChange={(event) => setForm((previous) => ({ ...previous, topic: event.target.value }))} />}</Field>
      {FIELDS.map((field) => (
        <Field key={field.key} label={field.label} hint={'hint' in field ? field.hint : undefined}>{(id) => <Textarea id={id} rows={field.key === 'activities' ? 4 : 2} value={form[field.key]} disabled={locked} onChange={(event) => setForm((previous) => ({ ...previous, [field.key]: event.target.value }))} />}</Field>
      ))}
      <ErrorNote error={save.error} />
    </Modal>
  );
}

function ReviewerView({ persona }: { persona: Persona }) {
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const lookups = useLookups();
  const [week, setWeek] = useState(NEXT_WEEK);
  const plans = useLessonPlans({ campusId: scope, weekStarting: week });
  const teaching = useTeaching();
  const staff = useStaff();
  const [reviewing, setReviewing] = useState<LessonPlan | null>(null);
  const weekPlans = plans.data ?? [];
  const inScope = (classGroupId: string) => !scope || lookups.classGroup(classGroupId)?.campusId === scope;
  const expected = (teaching.data ?? []).filter((assignment) => assignment.subject && inScope(assignment.classGroupId));
  const queue = weekPlans.filter((plan) => plan.status === 'submitted');
  const byTeacher = [...new Set(expected.map((assignment) => assignment.staffId))].map((id) => {
    const mine = expected.filter((assignment) => assignment.staffId === id);
    const done = mine.filter((assignment) => weekPlans.some((plan) => plan.staffId === id && plan.classGroupId === assignment.classGroupId && plan.subject === assignment.subject && (plan.status === 'submitted' || plan.status === 'approved'))).length;
    return { id, expected: mine.length, done, outstanding: mine.length - done };
  }).sort((first, second) => second.outstanding - first.outstanding || lookups.staffName(first.id).localeCompare(lookups.staffName(second.id)));
  // Default order (most outstanding, then name) comes from the pre-sort above.
  const teacherSort = useSort(byTeacher, {
    listed: (teacherRow) => byTeacher.indexOf(teacherRow),
    teacher: (teacherRow) => lookups.staffName(teacherRow.id),
    done: (teacherRow) => teacherRow.done / teacherRow.expected,
  }, { key: 'listed', direction: 'asc' });
  if (plans.isLoading || teaching.isLoading || staff.isLoading || !lookups.ready) return <Loading />;
  const outstanding = byTeacher.reduce((total, teacherRow) => total + teacherRow.outstanding, 0);

  return (
    <>
      <PageHeader title="Lesson plans" subtitle="Review teachers’ weekly plans and see who still has plans to submit." />
      <WeekTabs week={week} onChange={setWeek} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Waiting for your review" value={queue.length} tone={queue.length ? 'warn' : 'ok'} />
        <Stat label="Approved" value={weekPlans.filter((plan) => plan.status === 'approved').length} hint={`of ${expected.length} expected`} />
        <Stat label="Not yet submitted" value={outstanding} hint={`${byTeacher.filter((teacherRow) => teacherRow.outstanding).length} teachers`} tone={outstanding ? 'warn' : undefined} />
      </div>
      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader title="Waiting for review" />
          {queue.length === 0 ? <EmptyState title="Nothing to review" /> : (
            <ul className="divide-y divide-line">
              {queue.map((lessonPlan) => (
                <li key={lessonPlan.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{lessonPlan.subject} · {lookups.className(lessonPlan.classGroupId).split(' – ')[0]}</p>
                    <p className="truncate text-muted">{lookups.staffName(lessonPlan.staffId)} · {lessonPlan.topic}</p>
                  </div>
                  <Button variant="secondary" onClick={() => setReviewing(lessonPlan)}>Review</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Submission by teacher" subtitle="Submitted or approved, out of the plans expected for the week shown" />
          <Table>
            <thead><tr><SortHeader {...teacherSort.header('teacher')}>Teacher</SortHeader><SortHeader {...teacherSort.header('done')} align="right" hint={DONE_HINT}>Done</SortHeader></tr></thead>
            <tbody>
              {teacherSort.sorted.map((teacherRow) => (
                <tr key={teacherRow.id}>
                  <td>{lookups.staffName(teacherRow.id)}</td>
                  <td className="text-right tabular-nums"><span className={clsx(teacherRow.outstanding && 'text-amber-700')}>{teacherRow.done}/{teacherRow.expected}</span></td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      </div>
      {reviewing && <ReviewModal plan={reviewing} reviewerId={persona.staffId ?? persona.id} onClose={() => setReviewing(null)} />}
    </>
  );
}

function ReviewModal({ plan, reviewerId, onClose }: { plan: LessonPlan; reviewerId: string; onClose: () => void }) {
  const lookups = useLookups();
  const review = useReviewLessonPlan();
  const [note, setNote] = useState('');
  const decide = (approve: boolean) => review.mutate({ id: plan.id, approve, note, reviewerId }, { onSuccess: onClose });
  return (
    <Modal
      open
      size="lg"
      title={`${plan.subject} · ${lookups.className(plan.classGroupId).split(' – ')[0]}`}
      onClose={onClose}
      footer={<><Button variant="secondary" busy={review.isPending} onClick={() => decide(false)}>Return for changes</Button><Button busy={review.isPending} onClick={() => decide(true)}>Approve</Button></>}
    >
      <p className="text-sm text-muted">{lookups.staffName(plan.staffId)} · week of {weekLabel(plan.weekStarting)} · submitted {plan.submittedAt ? formatDate(plan.submittedAt, { day: 'numeric', month: 'short' }) : ''}</p>
      <dl className="space-y-3 text-sm">
        <div><dt className="font-medium">Topic</dt><dd>{plan.topic}</dd></div>
        {FIELDS.map((field) => <div key={field.key}><dt className="font-medium">{field.label}</dt><dd className="whitespace-pre-line text-muted">{plan[field.key] || '—'}</dd></div>)}
      </dl>
      <Field label="Comment for the teacher" hint="Required when returning a plan">{(id) => <Textarea id={id} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      <ErrorNote error={review.error} />
    </Modal>
  );
}
