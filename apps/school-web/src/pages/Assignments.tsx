import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { MessageSquareText } from 'lucide-react';
import { useState } from 'react';
import { SortHeader, useSort } from '../components/sorting';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Input, Loading, PageHeader, Select, Stat, Table, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAcknowledge, useAssignment, useAssignments, useGuardian, usePublishAssignment, useRecordSubmission, useStudents } from '../data/queries';
import type { Assignment, DeliveryStatus, SubmissionStatus } from '../data/types';
import { can, subjectsTaught, teacherClassIds } from '../domain/access';
import { DatePicker } from '../components/DatePicker';
import { isSchoolDay, termOn } from '../domain/calendar';
import { DEMO_TODAY, formatDate, nextSchoolDays } from '../domain/dates';
import { bestDelivery, CHANNEL_LABEL, parentMessage, reachSummary, smsSegments } from '../domain/delivery';
import { usePersona, useSession } from '../session';

const DELIVERY_TONE: Record<DeliveryStatus, Tone> = { queued: 'neutral', sent: 'info', delivered: 'ok', read: 'ok', failed: 'bad', undeliverable: 'bad' };
const SUBMISSION_LABEL: Record<SubmissionStatus, string> = { pending: 'Not yet', submitted: 'Submitted', late: 'Submitted late', excused: 'Excused', not_submitted: 'Not submitted' };
// Best outcome first on the first click; failures last.
const DELIVERY_RANK: Record<DeliveryStatus, number> = { read: 5, delivered: 4, sent: 3, queued: 2, failed: 1, undeliverable: 0 };
const HINTS = {
  reached: 'Pupils whose parent was confirmed reached by push, WhatsApp, SMS or email, out of all pupils the assignment went to. A parent who only has the in-app copy counts as reached.',
  acknowledged: 'Parents who tapped “I’ve seen this” in the app. It shows they saw the assignment, not that the work is done.',
  submitted: 'Pupils the teacher has recorded as submitted, including late submissions.',
  delivery: 'What the provider reported for the parent message on each channel. The in-app inbox copy is not shown: every parent gets it.',
};
const dueLabel = (isoDate: string) => formatDate(isoDate, { weekday: 'long', day: 'numeric', month: 'short' });

export function AssignmentsPage() {
  const persona = usePersona();
  return persona.role === 'parent' ? <ParentAssignments /> : <StaffAssignments />;
}

function StaffAssignments() {
  const persona = usePersona();
  const { campusId } = useSession();
  const lookups = useLookups();
  const list = useAssignments(persona.role === 'teacher' ? { classGroupIds: teacherClassIds(persona) } : { campusId });
  const { sorted, header } = useSort(list.data ?? [], {
    published: (assignment) => assignment.publishedAt,
    assignment: (assignment) => `${assignment.subject}: ${assignment.title}`,
    class: (assignment) => lookups.className(assignment.classGroupId),
    due: (assignment) => assignment.dueOn,
    reached: (assignment) => reachSummary(assignment).delivered,
    acknowledged: (assignment) => reachSummary(assignment).acknowledged,
    submitted: (assignment) => reachSummary(assignment).submitted,
  }, { key: 'published', direction: 'desc' });

  return (
    <>
      <PageHeader
        title="Assignments"
        subtitle="Sent, delivered, acknowledged and submitted are tracked separately"
        actions={can(persona, 'assignment.create') && <Link to="/assignments/new" className="inline-flex min-h-10 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800">New assignment</Link>}
      />
      <Card>
        {list.isLoading || !lookups.ready ? <Loading variant="inline" /> : list.error ? <ErrorNote error={list.error} /> : list.data!.length === 0 ? (
          <EmptyState title="No assignments yet" />
        ) : (
          <Table>
            <thead>
              <tr>
                <SortHeader {...header('assignment')}>Assignment</SortHeader>
                <SortHeader {...header('class')} className="hidden md:table-cell">Class</SortHeader>
                <SortHeader {...header('due')}>Due</SortHeader>
                <SortHeader {...header('reached')} hint={HINTS.reached}>Parents reached</SortHeader>
                <SortHeader {...header('acknowledged')} className="hidden sm:table-cell" hint={HINTS.acknowledged}>Acknowledged</SortHeader>
                <SortHeader {...header('submitted')} className="hidden sm:table-cell" hint={HINTS.submitted}>Submitted</SortHeader>
              </tr>
            </thead>
            <tbody>
              {sorted.map((assignment) => {
                const reach = reachSummary(assignment);
                return (
                  <tr key={assignment.id} className="hover:bg-canvas">
                    <td><Link to="/assignments/$assignmentId" params={{ assignmentId: assignment.id }} className="font-medium hover:text-brand-700">{assignment.subject}: {assignment.title}</Link></td>
                    <td className="hidden text-muted md:table-cell">{lookups.className(assignment.classGroupId)}</td>
                    <td className="whitespace-nowrap">{formatDate(assignment.dueOn, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                    <td className="tabular-nums">{reach.delivered}/{reach.recipients}{reach.failed > 0 && <span className="ml-2"><Badge tone="bad">{reach.failed} failed</Badge></span>}</td>
                    <td className="hidden tabular-nums sm:table-cell">{reach.acknowledged}</td>
                    <td className="hidden tabular-nums sm:table-cell">{reach.submitted}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

function ParentAssignments() {
  const persona = usePersona();
  const guardian = useGuardian(persona.guardianId ?? '');
  const studentIds = guardian.data?.studentIds ?? [];
  const list = useAssignments({ studentIds });
  const students = useStudents({});
  const acknowledge = useAcknowledge();
  const lookups = useLookups();
  if (guardian.isLoading || list.isLoading || students.isLoading || !lookups.ready) return <Loading />;
  const nameOf = (id: string) => students.data?.find((student) => student.id === id)?.firstName ?? 'your child';

  return (
    <>
      <PageHeader title="Assignments" subtitle="Homework set for your children" />
      <ErrorNote error={list.error ?? acknowledge.error} />
      <div className="space-y-4">
        {list.data!.map((assignment) =>
          assignment.recipients.filter((recipient) => studentIds.includes(recipient.studentId)).map((recipient) => (
            <Card key={`${assignment.id}-${recipient.studentId}`} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-muted">{nameOf(recipient.studentId)} · {lookups.className(assignment.classGroupId)}</p>
                  <h2 className="mt-0.5 font-semibold">{assignment.subject}: {assignment.title}</h2>
                  <p className="mt-2 text-sm">{assignment.instructions}</p>
                  {assignment.materials && <p className="mt-1 text-sm text-muted">Materials: {assignment.materials}</p>}
                  <p className="mt-2 text-sm font-medium">Due {dueLabel(assignment.dueOn)}</p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge tone={recipient.submission === 'submitted' ? 'ok' : 'neutral'}>{SUBMISSION_LABEL[recipient.submission]}</Badge>
                  {recipient.acknowledgedAt ? (
                    <Badge tone="brand">You acknowledged this</Badge>
                  ) : (
                    <Button variant="secondary" busy={acknowledge.isPending} onClick={() => acknowledge.mutate({ assignmentId: assignment.id, studentId: recipient.studentId, guardianId: persona.guardianId! })}>
                      I've seen this
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          )),
        )}
      </div>
      <p className="mt-4 text-xs text-muted">Acknowledging tells the teacher you've seen the assignment. It is not a record that the work is done; the teacher records submissions.</p>
    </>
  );
}

export function NewAssignmentPage() {
  const persona = usePersona();
  const lookups = useLookups();
  const navigate = useNavigate();
  const publish = usePublishAssignment();
  const myClasses = teacherClassIds(persona);
  const [classGroupId, setClassGroupId] = useState(myClasses[0] ?? '');
  const subjects = subjectsTaught(persona, classGroupId);
  const [form, setForm] = useState({ subject: subjects.includes('Phonics') ? 'Phonics' : (subjects[0] ?? ''), title: 'Letters A to E', materials: 'pages 12 and 13 of the Phonics Workbook', instructions: 'Identify letters A–E and practise writing each one five times.', dueOn: nextSchoolDays(DEMO_TODAY, 2)[1]! });
  const set = (field: keyof typeof form) => (event: { target: { value: string } }) => setForm((previous) => ({ ...previous, [field]: event.target.value }));
  const message = parentMessage({ subject: form.subject, title: form.title, materials: form.materials, dueLabel: dueLabel(form.dueOn), schoolName: lookups.school?.name ?? 'School' });
  const segments = smsSegments(message);
  const valid = form.subject.trim() && form.title.trim().length >= 3 && form.instructions.trim().length >= 5 && form.dueOn >= DEMO_TODAY;

  if (!can(persona, 'assignment.create')) return <ErrorNote error={new Error('Only class and subject teachers create assignments.')} />;

  return (
    <>
      <PageHeader title="New assignment" subtitle="For one of your classes" />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="space-y-4 p-5 lg:col-span-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Class">
              {(id) => (
                <Select
                  id={id}
                  value={classGroupId}
                  onValueChange={(value) => {
                    setClassGroupId(value);
                    setForm((previous) => ({ ...previous, subject: subjectsTaught(persona, value)[0] ?? '' }));
                  }}
                  options={myClasses.map((myClassGroup) => ({ value: myClassGroup, label: lookups.className(myClassGroup) }))}
                />
              )}
            </Field>
            <Field label="Subject">
              {(id) => <Select id={id} value={form.subject} onValueChange={(value) => setForm((previous) => ({ ...previous, subject: value }))} options={subjects.map((subject) => ({ value: subject, label: subject }))} />}
            </Field>
            <Field label="Due date">
              {(id) => (
                <DatePicker
                  id={id}
                  value={form.dueOn}
                  onChange={(value) => setForm((previous) => ({ ...previous, dueOn: value }))}
                  min={nextSchoolDays(DEMO_TODAY, 1)[0]}
                  max={lookups.school ? termOn(lookups.school.session, DEMO_TODAY)?.endsOn : undefined}
                  isDisabled={(isoDate) => !!lookups.school && !isSchoolDay(lookups.school.session, isoDate)}
                  disabledHint="Only school days this term can be chosen. Weekends, the mid-term break and holidays are greyed out."
                />
              )}
            </Field>
          </div>
          <Field label="Title">{(id) => <Input id={id} value={form.title} onChange={set('title')} />}</Field>
          <Field label="Book, pages or materials" hint="Shown to parents so they can help at home">{(id) => <Input id={id} value={form.materials} onChange={set('materials')} />}</Field>
          <Field label="Instructions">{(id) => <Textarea id={id} rows={4} value={form.instructions} onChange={set('instructions')} />}</Field>
          <ErrorNote error={publish.error} />
          <div className="flex justify-end gap-2">
            <Link to="/assignments" className="inline-flex min-h-10 items-center rounded-lg border border-line px-4 text-sm font-semibold hover:bg-canvas">Cancel</Link>
            <Button disabled={!valid} busy={publish.isPending} onClick={() => publish.mutate({ input: { ...form, classGroupId }, authorId: persona.staffId ?? persona.id }, { onSuccess: (assignment) => void navigate({ to: '/assignments/$assignmentId', params: { assignmentId: assignment.id } }) })}>
              Publish and notify parents
            </Button>
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Parent message preview" subtitle="Exactly what parents receive" />
          <div className="space-y-4 p-5">
            <div className="flex gap-3 rounded-xl bg-brand-50 p-4">
              <MessageSquareText className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
              <p className="text-sm">{message}</p>
            </div>
            <p className="text-xs text-muted">{message.length} characters · {segments} SMS segment{segments > 1 ? 's' : ''}{segments > 1 && '. Shorter messages cost less to send.'}</p>
            <div className="text-sm">
              <p className="font-medium">How parents are reached</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
                <li>Every parent gets it in the Nurtura app inbox.</li>
                <li>Parents with the app: push notification; if that fails, SMS.</li>
                <li>Parents without the app: SMS.</li>
                <li>Verbal reminders and the homework diary still count.</li>
              </ul>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}

export function AssignmentDetailPage() {
  const { assignmentId = '' } = useParams({ strict: false });
  const persona = usePersona();
  const lookups = useLookups();
  const assignment = useAssignment(assignmentId);
  const students = useStudents({ classGroupId: assignment.data?.classGroupId });
  const record = useRecordSubmission();
  const nameOf = (id: string) => {
    const student = students.data?.find((candidate) => candidate.id === id);
    return student ? `${student.firstName} ${student.lastName}` : id;
  };
  const recipientSort = useSort(assignment.data?.recipients ?? [], {
    listed: (recipient) => assignment.data?.recipients.indexOf(recipient),
    pupil: (recipient) => nameOf(recipient.studentId),
    delivery: (recipient) => DELIVERY_RANK[bestDelivery(recipient)],
    acknowledged: (recipient) => recipient.acknowledgedAt,
    submission: (recipient) => SUBMISSION_LABEL[recipient.submission],
  }, { key: 'listed', direction: 'asc' });
  if (assignment.isLoading || students.isLoading || !lookups.ready) return <Loading />;
  if (assignment.error) return <ErrorNote error={assignment.error} />;
  const assignmentRecord: Assignment = assignment.data!;
  const reach = reachSummary(assignmentRecord);
  const canRecord = persona.role === 'teacher' && teacherClassIds(persona).includes(assignmentRecord.classGroupId);

  return (
    <>
      <PageHeader title={`${assignmentRecord.subject}: ${assignmentRecord.title}`} subtitle={`${lookups.className(assignmentRecord.classGroupId)} · Due ${dueLabel(assignmentRecord.dueOn)} · Set by ${lookups.staffName(assignmentRecord.authorId)}`} actions={<Badge tone="info">Delivery reports simulated in the demo</Badge>} />
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Pupils" value={reach.recipients} />
        <Stat label="Delivered" value={reach.delivered} tone="ok" hint="Confirmed by the provider" />
        <Stat label="Awaiting report" value={reach.awaitingReport} hint="Sent, no report yet" />
        <Stat label="Queued" value={reach.queued} />
        <Stat label="Failed" value={reach.failed} tone={reach.failed ? 'bad' : undefined} />
        <Stat label="Acknowledged" value={reach.acknowledged} hint={`${reach.submitted} submitted`} />
      </div>
      <Card className="mt-6">
        <CardHeader title="Pupils and parents" subtitle={assignmentRecord.instructions} />
        <Table>
          <thead>
            <tr>
              <SortHeader {...recipientSort.header('pupil')}>Pupil</SortHeader>
              <SortHeader {...recipientSort.header('delivery')} hint={HINTS.delivery}>Delivery</SortHeader>
              <SortHeader {...recipientSort.header('acknowledged')} className="hidden md:table-cell" hint={HINTS.acknowledged}>Acknowledged</SortHeader>
              {/* Not sortable while the teacher edits it in place: the row would jump on change. */}
              {canRecord ? <th>Submission</th> : <SortHeader {...recipientSort.header('submission')}>Submission</SortHeader>}
            </tr>
          </thead>
          <tbody>
            {recipientSort.sorted.map((recipient) => (
              <tr key={recipient.studentId}>
                <td className="font-medium">{nameOf(recipient.studentId)}</td>
                <td>
                  <span className="flex flex-wrap gap-1">
                    {recipient.deliveries.filter((delivery) => delivery.channel !== 'in_app').map((delivery, index) => (
                      <Badge key={index} tone={DELIVERY_TONE[delivery.status]}>{CHANNEL_LABEL[delivery.channel]}: {delivery.status}</Badge>
                    ))}
                  </span>
                </td>
                <td className="hidden md:table-cell">{recipient.acknowledgedAt ? <Badge tone="brand">Yes</Badge> : <span className="text-muted">Not yet</span>}</td>
                <td>
                  {canRecord ? (
                    <Select
                      size="sm"
                      label={`Submission for ${nameOf(recipient.studentId)}`}
                      value={recipient.submission}
                      disabled={record.isPending && record.variables?.studentId === recipient.studentId} onValueChange={(value) => record.mutate({ assignmentId: assignmentRecord.id, studentId: recipient.studentId, submission: value as SubmissionStatus })}
                      options={(Object.keys(SUBMISSION_LABEL) as SubmissionStatus[]).map((submissionStatus) => ({ value: submissionStatus, label: SUBMISSION_LABEL[submissionStatus] }))}
                      className="min-w-40"
                    />
                  ) : (
                    SUBMISSION_LABEL[recipient.submission]
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
