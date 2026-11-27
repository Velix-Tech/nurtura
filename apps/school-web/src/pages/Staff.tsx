import { Link, useParams } from '@tanstack/react-router';
import clsx from 'clsx';
import { Search, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DatePicker } from '../components/DatePicker';
import { SortHeader, useSort } from '../components/sorting';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, InfoTip, Input, Loading, Modal, PageHeader, Select, Stat, Table, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import {
  useAddStaff, useDecideLeave, useLeaveRequests, useMarkStaffAttendance, useSchool, useStaff, useStaffAttendance, useStaffAttendanceFor, useSetStaffDuty, useStaffMember, useTeaching, useUpdateStaff, useWorkload,
} from '../data/queries';
import type { LeaveRequest, Staff, StaffAttendanceStatus, StaffRole } from '../data/types';
import { can } from '../domain/access';
import { countSchoolDays, isSchoolDay } from '../domain/calendar';
import { DEMO_TODAY, formatDate, formatTime, previousSchoolDays } from '../domain/dates';
import { usePersona, useSession } from '../session';

const ROLES: StaffRole[] = ['Proprietor', 'Principal', 'Head Mistress', 'Vice Principal (Academics)', 'Vice Principal (Admin)', 'Assistant Head Mistress', 'Counsellor', 'Teacher', 'Bursar', 'Administrator', 'Non-teaching'];
const ATTENDANCE_STATUS: Record<StaffAttendanceStatus, { label: string; tone: Tone }> = {
  present: { label: 'Signed in', tone: 'ok' },
  late: { label: 'Late', tone: 'warn' },
  absent: { label: 'Absent', tone: 'bad' },
  on_leave: { label: 'On leave', tone: 'info' },
};
export const LEAVE_TYPES: Record<LeaveRequest['type'], string> = {
  annual: 'Annual leave', sick: 'Sick leave', maternity: 'Maternity leave', paternity: 'Paternity leave', compassionate: 'Compassionate leave', study: 'Study leave', other: 'Other',
};
const HINTS = {
  login: 'Whether this person has their own account to sign in to Nurtura. Non-teaching staff often don’t need one; they are still part of the staff record.',
  subjects: 'Subjects taught, counted once per class: Mathematics in two classes counts as two.',
  outstandingScores: 'Continuous assessment (CA) marks still to enter this term in this teacher’s classes and subjects: each student’s subject counts once while its 1st or 2nd CA mark is blank.',
};
const LEAVE_TONE: Record<LeaveRequest['status'], Tone> = { pending: 'warn', approved: 'ok', declined: 'bad', cancelled: 'neutral' };

const TABS = [
  { key: 'directory', label: 'Directory' },
  { key: 'signin', label: 'Staff sign-in' },
  { key: 'leave', label: 'Leave requests' },
  { key: 'workload', label: 'Teaching workload' },
] as const;

/** Staff in scope: principals see their campus; the proprietor sees both (or the campus selected). */
function useScope() {
  const persona = usePersona();
  const { campusId } = useSession();
  return persona.campusId ?? campusId;
}

export function StaffPage() {
  const persona = usePersona();
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('directory');
  const [adding, setAdding] = useState(false);
  const leave = useLeaveRequests({ campusId: useScope() });
  const pending = (leave.data ?? []).filter((leaveRequest) => leaveRequest.status === 'pending').length;
  if (!can(persona, 'staff.view')) return <ErrorNote error={new Error('Only school leadership can view the staff list.')} />;

  return (
    <>
      <PageHeader title="Staff" subtitle="Everyone who works at the school, teaching and non-teaching" actions={can(persona, 'staff.manage') && <Button onClick={() => setAdding(true)}><UserPlus className="size-4" aria-hidden /> Add staff member</Button>} />
      <div role="tablist" aria-label="Staff sections" className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
        {TABS.map((tabItem) => (
          <button key={tabItem.key} role="tab" aria-selected={tab === tabItem.key} onClick={() => setTab(tabItem.key)} className={clsx('inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-medium', tab === tabItem.key ? 'bg-brand-700 text-white' : 'text-ink hover:bg-canvas')}>
            {tabItem.label}
            {tabItem.key === 'leave' && pending > 0 && <span className={clsx('rounded-full px-1.5 text-xs', tab === tabItem.key ? 'bg-white/20' : 'bg-amber-100 text-amber-800')}>{pending}</span>}
          </button>
        ))}
      </div>
      {tab === 'directory' && <Directory />}
      {tab === 'signin' && <SignIn />}
      {tab === 'leave' && <LeaveQueue />}
      {tab === 'workload' && <WorkloadView />}
      {adding && <AddStaffModal onClose={() => setAdding(false)} />}
    </>
  );
}

function Directory() {
  const scope = useScope();
  const lookups = useLookups();
  const staff = useStaff();
  const teaching = useTeaching();
  const today = useStaffAttendance(DEMO_TODAY);
  const [searchText, setSearchText] = useState('');
  const [role, setRole] = useState('all');
  const filtered = (staff.data ?? [])
    .filter((staffMember) => (!scope || staffMember.campusId === scope) && staffMember.employmentStatus !== 'ended')
    .filter((staffMember) => role === 'all' || staffMember.role === role)
    .filter((staffMember) => !searchText.trim() || `${staffMember.fullName} ${staffMember.title} ${staffMember.phone}`.toLowerCase().includes(searchText.trim().toLowerCase()))
    .sort((first, second) => first.fullName.localeCompare(second.fullName));
  const attendanceOf = (staffId: string) => today.data?.find((record) => record.staffId === staffId);
  // Default order: by role (proprietor and leadership first), then name; ties keep the name order above.
  const { sorted: list, header } = useSort(filtered, {
    role: (staffMember) => ROLES.indexOf(staffMember.role),
    name: (staffMember) => staffMember.fullName,
    campus: (staffMember) => lookups.campusName(staffMember.campusId),
    today: (staffMember) => (staffMember.role === 'Proprietor' ? null : attendanceOf(staffMember.id)?.status),
    login: (staffMember) => (staffMember.hasLogin ? 1 : 0),
  }, { key: 'role', direction: 'asc' });
  if (staff.isLoading || teaching.isLoading || !lookups.ready) return <Loading />;
  const teachingSummary = (id: string) => {
    const mine = teaching.data!.filter((assignment) => assignment.staffId === id);
    const forms = mine.filter((assignment) => assignment.kind === 'class_teacher').map((assignment) => lookups.className(assignment.classGroupId).split(' – ')[0]);
    const subjects = mine.filter((assignment) => assignment.subject).length;
    if (!mine.length) return '—';
    return [forms.length ? `Class teacher: ${forms.join(', ')}` : null, subjects ? `${subjects} subject${subjects > 1 ? 's' : ''} taught` : null].filter(Boolean).join(' · ');
  };

  return (
    <Card>
      <div className="flex flex-wrap gap-3 border-b border-line p-4">
        <label className="relative min-w-60 flex-1">
          <span className="sr-only">Search staff</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search by name, role or phone" className="pl-9" />
        </label>
        <div className="w-full sm:w-56"><Select label="Role" value={role} onValueChange={setRole} options={[{ value: 'all', label: 'All roles' }, ...ROLES.map((staffRole) => ({ value: staffRole, label: staffRole }))]} /></div>
      </div>
      {list.length === 0 ? <EmptyState title="No staff match" /> : (
        <Table>
          <thead>
            <tr>
              <SortHeader {...header('name')}>Name</SortHeader>
              <th className="hidden md:table-cell">Teaching</th>
              <SortHeader {...header('campus')} className="hidden sm:table-cell">Campus</SortHeader>
              <SortHeader {...header('today')}>Today</SortHeader>
              <SortHeader {...header('login')} className="hidden lg:table-cell" hint={HINTS.login}>Nurtura login</SortHeader>
            </tr>
          </thead>
          <tbody>
            {list.map((staffMember) => {
              const attendance = attendanceOf(staffMember.id);
              return (
                <tr key={staffMember.id} className="hover:bg-canvas">
                  <td>
                    <Link to="/staff/$staffId" params={{ staffId: staffMember.id }} className="flex items-center gap-3 hover:text-brand-700">
                      <Avatar name={staffMember.fullName} size="sm" />
                      <span><span className="font-medium">{staffMember.fullName}</span><span className="block text-xs text-muted">{staffMember.title}{staffMember.duties?.includes('exam_officer') && ' · Exam officer'}</span></span>
                    </Link>
                  </td>
                  <td className="hidden text-sm text-muted md:table-cell">{teachingSummary(staffMember.id)}</td>
                  <td className="hidden text-muted sm:table-cell">{lookups.campusName(staffMember.campusId)}</td>
                  <td>{staffMember.role === 'Proprietor' ? <span className="text-xs text-muted">—</span> : attendance ? <Badge tone={ATTENDANCE_STATUS[attendance.status].tone}>{ATTENDANCE_STATUS[attendance.status].label}{attendance.signedInAt ? ` ${formatTime(attendance.signedInAt)}` : ''}</Badge> : <Badge>Not yet</Badge>}</td>
                  <td className="hidden lg:table-cell">{staffMember.hasLogin ? <Badge tone="brand">Has login</Badge> : <span className="text-xs text-muted">No login</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
      <p className="border-t border-line px-5 py-3 text-xs text-muted">{list.length} staff · Non-teaching staff don't need a Nurtura login but are part of the school record.</p>
    </Card>
  );
}

function SignIn() {
  const persona = usePersona();
  const scope = useScope();
  const lookups = useLookups();
  const staff = useStaff();
  const [date, setDate] = useState(DEMO_TODAY);
  const attendance = useStaffAttendance(date);
  const mark = useMarkStaffAttendance();
  if (staff.isLoading || attendance.isLoading || !lookups.ready) return <Loading />;
  const list = staff.data!.filter((staffMember) => (!scope || staffMember.campusId === scope) && staffMember.employmentStatus !== 'ended' && staffMember.role !== 'Proprietor');
  const counts = (staffAttendanceStatus: StaffAttendanceStatus) => list.filter((staffMember) => attendance.data!.find((record) => record.staffId === staffMember.id)?.status === staffAttendanceStatus).length;
  const notIn = list.filter((staffMember) => !attendance.data!.some((record) => record.staffId === staffMember.id)).length;

  return (
    <>
      <Card className="mb-6 flex flex-wrap items-end gap-4 p-4">
        <label className="w-full sm:w-64">
          <span className="mb-1 block text-sm font-medium">Date</span>
          <DatePicker label="Sign-in date" value={date} onChange={setDate} min={previousSchoolDays(DEMO_TODAY, 10)[0]} max={DEMO_TODAY} isDisabled={(isoDate) => !!lookups.school && !isSchoolDay(lookups.school.session, isoDate)} disabledHint="Weekends and holidays are greyed out." />
        </label>
        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-5">
          <Stat label="Signed in" value={counts('present')} />
          <Stat label="Late" value={counts('late')} tone={counts('late') ? 'warn' : undefined} />
          <Stat label="Absent" value={counts('absent')} tone={counts('absent') ? 'bad' : undefined} />
          <Stat label="On leave" value={counts('on_leave')} />
          <Stat label="Not yet recorded" value={notIn} />
        </div>
      </Card>
      <Card>
        <CardHeader title="Staff sign-in" subtitle="Recorded by the school office or leadership. A sign-in records arrival, not where someone is later in the day." />
        <Table>
          <thead><tr><th>Name</th><th>Status</th><th><span className="sr-only">Record</span></th></tr></thead>
          <tbody>
            {list.map((staffMember) => {
              const record = attendance.data!.find((entry) => entry.staffId === staffMember.id);
              return (
                <tr key={staffMember.id}>
                  <td><span className="font-medium">{staffMember.fullName}</span><span className="block text-xs text-muted">{staffMember.title}</span></td>
                  <td>{record ? <Badge tone={ATTENDANCE_STATUS[record.status].tone}>{ATTENDANCE_STATUS[record.status].label}{record.signedInAt ? ` ${formatTime(record.signedInAt)}` : ''}</Badge> : <Badge>Not yet</Badge>}</td>
                  <td className="text-right whitespace-nowrap">
                    {(['present', 'late', 'absent'] as const).map((status) => (
                      <Button key={status} variant={record?.status === status ? 'primary' : 'ghost'} className="min-h-9 px-2.5" disabled={mark.isPending && mark.variables?.staffId === staffMember.id} onClick={() => mark.mutate({ staffId: staffMember.id, date, status, actorId: persona.staffId ?? persona.id })}>
                        {status === 'present' ? 'Present' : status === 'late' ? 'Late' : 'Absent'}
                      </Button>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        <ErrorNote error={mark.error} />
      </Card>
    </>
  );
}

function LeaveQueue() {
  const persona = usePersona();
  const scope = useScope();
  const lookups = useLookups();
  const leave = useLeaveRequests({ campusId: scope });
  const decide = useDecideLeave();
  const [declining, setDeclining] = useState<LeaveRequest | null>(null);
  const [note, setNote] = useState('');
  if (leave.isLoading || !lookups.ready) return <Loading />;
  const actor = persona.staffId ?? persona.id;
  const days = (leaveRequest: LeaveRequest) => (lookups.school ? countSchoolDays(leaveRequest.startsOn, leaveRequest.endsOn, (isoDate) => isSchoolDay(lookups.school!.session, isoDate)) : 0);

  return (
    <Card>
      <CardHeader title="Leave requests" subtitle="Approve or decline. Approved leave shows on the staff sign-in sheet." />
      {(leave.data ?? []).length === 0 ? <EmptyState title="No leave requests" /> : (
        <ul className="divide-y divide-line">
          {leave.data!.map((leaveRequest) => (
            <li key={leaveRequest.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 text-sm">
                <p className="font-medium">{lookups.staffName(leaveRequest.staffId)} · {LEAVE_TYPES[leaveRequest.type]}</p>
                <p className="text-muted">{formatDate(leaveRequest.startsOn)} – {formatDate(leaveRequest.endsOn)} · {days(leaveRequest)} school day{days(leaveRequest) === 1 ? '' : 's'}{leaveRequest.coverStaffId ? ` · Cover: ${lookups.staffName(leaveRequest.coverStaffId)}` : ''}</p>
                <p className="mt-1">{leaveRequest.reason}</p>
                {leaveRequest.decisionNote && <p className="mt-1 text-xs text-muted">Note: {leaveRequest.decisionNote}</p>}
              </div>
              {leaveRequest.status === 'pending' && can(persona, 'leave.approve') ? (
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => { setDeclining(leaveRequest); setNote(''); }}>Decline</Button>
                  <Button busy={decide.isPending} onClick={() => decide.mutate({ id: leaveRequest.id, approve: true, note: '', actorId: actor })}>Approve</Button>
                </div>
              ) : (
                <Badge tone={LEAVE_TONE[leaveRequest.status]}>{leaveRequest.status === 'approved' && leaveRequest.decidedBy ? `Approved by ${lookups.staffName(leaveRequest.decidedBy)}` : leaveRequest.status}</Badge>
              )}
            </li>
          ))}
        </ul>
      )}
      <ErrorNote error={decide.error} />
      {declining && (
        <Modal open title="Decline leave request" onClose={() => setDeclining(null)} footer={<><Button variant="secondary" onClick={() => setDeclining(null)}>Cancel</Button><Button variant="danger" busy={decide.isPending} onClick={() => decide.mutate({ id: declining.id, approve: false, note, actorId: actor }, { onSuccess: () => setDeclining(null) })}>Decline</Button></>}>
          <Field label="Reason (shared with the staff member)">{(id) => <Textarea id={id} rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. These dates fall in the examination week; can we move them?" />}</Field>
          <ErrorNote error={decide.error} />
        </Modal>
      )}
    </Card>
  );
}

function WorkloadView() {
  const scope = useScope();
  const lookups = useLookups();
  const workload = useWorkload(scope);
  const { sorted, header } = useSort(workload.data ?? [], {
    teacher: (teacherWorkload) => lookups.staffName(teacherWorkload.staffId),
    subjects: (teacherWorkload) => teacherWorkload.subjectSlots,
    pupils: (teacherWorkload) => teacherWorkload.pupils,
    outstanding: (teacherWorkload) => teacherWorkload.outstandingScores,
  }, { key: 'subjects', direction: 'desc' });
  if (workload.isLoading || !lookups.ready) return <Loading />;
  return (
    <Card>
      <CardHeader title="Teaching workload" subtitle="Classes, subjects and pupils per teacher, and score entries still outstanding this term" />
      <Table>
        <thead>
          <tr>
            <SortHeader {...header('teacher')}>Teacher</SortHeader>
            <th className="hidden md:table-cell">Classes</th>
            <SortHeader {...header('subjects')} align="right" hint={HINTS.subjects}>Subjects</SortHeader>
            <SortHeader {...header('pupils')} align="right">Pupils</SortHeader>
            <SortHeader {...header('outstanding')} hint={HINTS.outstandingScores}>Outstanding scores</SortHeader>
          </tr>
        </thead>
        <tbody>
          {sorted.map((teacherWorkload) => (
            <tr key={teacherWorkload.staffId}>
              <td><Link to="/staff/$staffId" params={{ staffId: teacherWorkload.staffId }} className="font-medium hover:text-brand-700">{lookups.staffName(teacherWorkload.staffId)}</Link></td>
              <td className="hidden text-sm md:table-cell">{teacherWorkload.classes.map((classGroup) => <span key={classGroup} className="mr-1.5 inline-block">{lookups.className(classGroup).split(' – ')[0]}{teacherWorkload.formClasses.includes(classGroup) && <span className="text-brand-700">*</span>}</span>)}</td>
              <td className="text-right tabular-nums">{teacherWorkload.subjectSlots}</td>
              <td className="text-right tabular-nums">{teacherWorkload.pupils}</td>
              <td>{teacherWorkload.outstandingScores ? <Badge tone="warn">{teacherWorkload.outstandingScores} to enter</Badge> : <Badge tone="ok">Up to date</Badge>}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="border-t border-line px-5 py-3 text-xs text-muted">* class teacher. Workload supports planning; it is not a performance score.</p>
    </Card>
  );
}

function AddStaffModal({ onClose }: { onClose: () => void }) {
  const persona = usePersona();
  const school = useSchool();
  const add = useAddStaff();
  const campuses = (school.data?.campuses ?? []).filter((campus) => !persona.campusId || campus.id === persona.campusId);
  const [form, setForm] = useState({ fullName: '', role: 'Teacher' as StaffRole, title: '', campusId: campuses[0]?.id ?? '', phone: '', email: '', startedOn: DEMO_TODAY, invite: true });
  const set = (field: 'fullName' | 'title' | 'phone' | 'email') => (event: { target: { value: string } }) => setForm((previous) => ({ ...previous, [field]: event.target.value }));
  return (
    <Modal open size="lg" title="Add staff member" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={add.isPending} onClick={() => add.mutate(form, { onSuccess: onClose })}>Add staff member</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name">{(id) => <Input id={id} value={form.fullName} onChange={set('fullName')} />}</Field>
        <Field label="Role">{(id) => <Select id={id} value={form.role} onValueChange={(value) => setForm((previous) => ({ ...previous, role: value as StaffRole }))} options={ROLES.filter((staffRole) => staffRole !== 'Proprietor').map((role) => ({ value: role, label: role }))} />}</Field>
        <Field label="Job title" hint="e.g. Mathematics teacher, Security officer">{(id) => <Input id={id} value={form.title} onChange={set('title')} />}</Field>
        <Field label="Campus">{(id) => <Select id={id} value={form.campusId} onValueChange={(value) => setForm((previous) => ({ ...previous, campusId: value }))} options={campuses.map((campus) => ({ value: campus.id, label: campus.name }))} />}</Field>
        <Field label="Phone">{(id) => <Input id={id} value={form.phone} onChange={set('phone')} placeholder="+234…" inputMode="tel" />}</Field>
        <Field label="Email (optional)">{(id) => <Input id={id} value={form.email} onChange={set('email')} inputMode="email" />}</Field>
        <Field label="Start date">{(id) => <DatePicker id={id} value={form.startedOn} onChange={(value) => setForm((previous) => ({ ...previous, startedOn: value }))} />}</Field>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={form.invite && form.role !== 'Non-teaching'} disabled={form.role === 'Non-teaching'} onChange={(event) => setForm((previous) => ({ ...previous, invite: event.target.checked }))} />
        Invite them to sign in to Nurtura (simulated). Non-teaching staff usually don't need a login.
      </label>
      <p className="text-xs text-muted">Assign classes and subjects in School settings → Who teaches what.</p>
      <ErrorNote error={add.error} />
    </Modal>
  );
}

// Staff profile ---------------------------------------------------------------------------------------

export function StaffProfilePage() {
  const { staffId = '' } = useParams({ strict: false });
  const persona = usePersona();
  const lookups = useLookups();
  const member = useStaffMember(staffId);
  const teaching = useTeaching();
  const attendance = useStaffAttendanceFor(staffId);
  const leave = useLeaveRequests({ staffId });
  const update = useUpdateStaff();
  const setDuty = useSetStaffDuty();
  const byClass = useMemo(() => {
    const summaryByClass = new Map<string, { form: boolean; subjects: string[] }>();
    for (const assignment of (teaching.data ?? []).filter((row) => row.staffId === staffId)) {
      const summary = summaryByClass.get(assignment.classGroupId) ?? { form: false, subjects: [] };
      if (assignment.kind === 'class_teacher') summary.form = true;
      if (assignment.subject) summary.subjects.push(assignment.subject);
      summaryByClass.set(assignment.classGroupId, summary);
    }
    return summaryByClass;
  }, [teaching.data, staffId]);

  if (member.isLoading || !lookups.ready) return <Loading />;
  if (member.error) return <ErrorNote error={member.error} />;
  const staffMember: Staff = member.data!;
  const attendanceRows = attendance.data ?? [];
  const countStatus = (staffAttendanceStatus: StaffAttendanceStatus) => attendanceRows.filter((record) => record.status === staffAttendanceStatus).length;

  return (
    <>
      <PageHeader title={<span className="flex items-center gap-3"><Avatar name={staffMember.fullName} /> {staffMember.fullName}</span>} subtitle={`${staffMember.title} · ${lookups.campusName(staffMember.campusId)}`} actions={<span className="flex gap-1.5"><Badge tone="brand">{staffMember.role}</Badge>{staffMember.duties?.includes('exam_officer') && <Badge tone="info">Exam officer</Badge>}</span>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Phone" value={<span className="text-lg">{staffMember.phone}</span>} hint={staffMember.email ?? 'No email'} />
        <Stat label="Started" value={<span className="text-lg">{formatDate(staffMember.startedOn)}</span>} />
        <Stat label="Sign-in, last 2 weeks" value={`${countStatus('present') + countStatus('late')}/${attendanceRows.filter((record) => record.status !== 'on_leave').length}`} hint={`${countStatus('late')} late · ${countStatus('absent')} absent · ${countStatus('on_leave')} on leave`} />
        <Stat label="Nurtura login" value={<span className="flex items-center gap-1 text-lg">{staffMember.hasLogin ? 'Yes' : 'No'} <InfoTip label="About Nurtura login">{HINTS.login}</InfoTip></span>} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Classes and subjects" subtitle={byClass.size ? `${byClass.size} class${byClass.size > 1 ? 'es' : ''} · ${new Set([...byClass.values()].flatMap((summary) => summary.subjects)).size} subjects` : undefined} />
          {byClass.size === 0 ? <EmptyState title="No classes assigned" /> : (
            <ul className="divide-y divide-line">
              {[...byClass.entries()].map(([classId, summary]) => {
                const classGroup = lookups.classGroup(classId);
                const all = !!classGroup && classGroup.subjects.every((subject) => summary.subjects.includes(subject));
                return (
                  <li key={classId} className="px-5 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link to="/classes/$classId" params={{ classId }} className="font-medium hover:text-brand-700">{lookups.className(classId)}</Link>
                      <span className="flex gap-1.5">{summary.form && <Badge tone="brand">{classGroup?.classTeacherId === staffId ? 'Class teacher' : 'Assistant class teacher'}</Badge>}{all && <Badge tone="ok">All subjects</Badge>}</span>
                    </div>
                    {summary.subjects.length > 0 ? (
                      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`Subjects taught in ${lookups.className(classId)}`}>
                        {summary.subjects.map((subject) => <li key={subject} className="rounded-md bg-canvas px-2 py-0.5 text-xs">{subject}</li>)}
                      </ul>
                    ) : <p className="mt-0.5 text-xs text-muted">No subjects in this class</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Employment" />
          <div className="space-y-4 p-5">
            {can(persona, 'staff.manage') ? (
              <Field label="Status">
                {(id) => (
                  <Select id={id} value={staffMember.employmentStatus} disabled={update.isPending} onValueChange={(value) => update.mutate({ id: staffMember.id, patch: { employmentStatus: value as Staff['employmentStatus'] } })}
                    options={[{ value: 'active', label: 'Active' }, { value: 'on_leave', label: 'On extended leave' }, { value: 'ended', label: 'Left the school' }]} />
                )}
              </Field>
            ) : <Badge>{staffMember.employmentStatus}</Badge>}
            <ErrorNote error={update.error} />
            {can(persona, 'staff.manage') && (
              <div>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5 size-4 accent-brand-700 disabled:opacity-50" checked={!!staffMember.duties?.includes('exam_officer')} disabled={setDuty.isPending || (!staffMember.hasLogin && !staffMember.duties?.includes('exam_officer'))}
                    onChange={(event) => setDuty.mutate({ staffId: staffMember.id, duty: 'exam_officer', on: event.target.checked, actorId: persona.staffId ?? persona.id })} />
                  <span>Exam officer — schedules exams and sets their passwords</span>
                </label>
                {!staffMember.hasLogin && <p className="mt-1 text-xs text-muted">Needs a Nurtura login first.</p>}
                <ErrorNote error={setDuty.error} />
              </div>
            )}
            <div>
              <p className="text-sm font-medium">Leave history</p>
              <ul className="mt-2 space-y-2 text-sm">
                {(leave.data ?? []).map((leaveRequest) => (
                  <li key={leaveRequest.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas px-3 py-2">
                    <span>{LEAVE_TYPES[leaveRequest.type]} · {formatDate(leaveRequest.startsOn, { day: 'numeric', month: 'short' })}–{formatDate(leaveRequest.endsOn, { day: 'numeric', month: 'short' })}</span>
                    <Badge tone={LEAVE_TONE[leaveRequest.status]}>{leaveRequest.status}</Badge>
                  </li>
                ))}
                {(leave.data ?? []).length === 0 && <li className="text-muted">No leave this session.</li>}
              </ul>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
