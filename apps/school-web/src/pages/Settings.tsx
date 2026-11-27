import clsx from 'clsx';
import { Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { SortHeader, useSort } from '../components/sorting';
import { DatePicker } from '../components/DatePicker';
import { Badge, Button, Card, CardHeader, ErrorNote, Field, Input, Loading, Modal, PageHeader, Select, Table } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAddClassGroup, useAssignAllSubjects, useClassGroups, useSchool, useSetAssistantClassTeachers, useSetSubjectTeacher, useStaff, useStudents, useTeaching, useUpdateAssessment, useUpdateAttendanceTimes, useUpdateClassGroup, useUpdateCommunicationHours, useUpdateTerms } from '../data/queries';
import type { AcademicSession, AssessmentComponent, AttendanceTimes, ClassGroup, CommunicationHours, GradeBand, SeniorStream, Term } from '../data/types';
import { can } from '../domain/access';
import { classLabel, LEVEL_LADDER } from '../domain/calendar';
import { SENIOR_STREAMS, sectionOfLevel, subjectsFor } from '../domain/curriculum';
import { DAY_NAMES } from '../domain/communication';
import { DEFAULT_ATTENDANCE_TIMES } from '../domain/attendance';
import { formatDate } from '../domain/dates';
import { usePersona } from '../session';

const TABS = [
  { key: 'classes', label: 'Classes' },
  { key: 'teaching', label: 'Who teaches what' },
  { key: 'terms', label: 'Term dates' },
  { key: 'grading', label: 'Grading' },
  { key: 'communication', label: 'Communication hours' },
  { key: 'attendance', label: 'Attendance times' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

export function SettingsPage() {
  const persona = usePersona();
  const [tab, setTab] = useState<TabKey>('classes');
  if (!can(persona, 'settings.manage')) return <ErrorNote error={new Error('Only school management can change settings.')} />;
  return (
    <>
      <PageHeader title="School settings" subtitle="Classes, teachers, the academic calendar and grading" />
      <div role="tablist" aria-label="Settings sections" className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
        {TABS.map((tabOption) => (
          <button
            key={tabOption.key}
            role="tab"
            aria-selected={tab === tabOption.key}
            onClick={() => setTab(tabOption.key)}
            className={clsx('min-h-10 shrink-0 rounded-lg px-4 text-sm font-medium', tab === tabOption.key ? 'bg-brand-700 text-white' : 'text-ink hover:bg-canvas')}
          >
            {tabOption.label}
          </button>
        ))}
      </div>
      {tab === 'classes' && <ClassesTab />}
      {tab === 'teaching' && <TeachingTab />}
      {tab === 'terms' && <TermsTab />}
      {tab === 'grading' && <GradingTab />}
      {tab === 'communication' && <CommunicationTab />}
      {tab === 'attendance' && <AttendanceTimesTab />}
    </>
  );
}

// Classes ------------------------------------------------------------------------------------------

function ClassesTab() {
  const persona = usePersona();
  const lookups = useLookups();
  const classes = useClassGroups();
  const staff = useStaff();
  const students = useStudents({});
  const update = useUpdateClassGroup();
  const teaching = useTeaching();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<ClassGroup | null>(null);
  const [assisting, setAssisting] = useState<ClassGroup | null>(null);
  if (classes.isLoading || staff.isLoading || teaching.isLoading || !lookups.ready) return <Loading />;
  const assistantsOf = (classGroup: ClassGroup) => (teaching.data ?? []).filter((assignment) => assignment.classGroupId === classGroup.id && assignment.kind === 'class_teacher' && assignment.staffId !== classGroup.classTeacherId).map((assignment) => assignment.staffId);

  return (
    <div className="space-y-6">
      <div className="flex justify-end"><Button onClick={() => setAdding(true)}><Plus className="size-4" aria-hidden /> Add class</Button></div>
      <ErrorNote error={update.error} />
      {lookups.school!.campuses.map((campus) => (
        <Card key={campus.id}>
          <CardHeader title={campus.name} subtitle={`${lookups.school!.session.name} session`} />
          <ClassTable classGroups={classes.data!.filter((classGroup) => classGroup.campusId === campus.id)} pupilsIn={(classGroup) => (students.data ?? []).filter((student) => student.classGroupId === classGroup.id).length} row={(classGroup) => (
                <tr key={classGroup.id}>
                  <td className="font-medium">{classGroup.displayName}</td>
                  <td className="hidden text-muted sm:table-cell">{classGroup.level} · {classGroup.arm}{classGroup.stream ? ` · ${classGroup.stream}` : ""}</td>
                  <td className="min-w-52">
                    <Select
                      size="sm"
                      label={`Class teacher for ${classGroup.displayName}`}
                      value={classGroup.classTeacherId || 'none'}
                      onValueChange={(value) => update.mutate({ id: classGroup.id, patch: { classTeacherId: value === 'none' ? '' : value }, actorId: persona.staffId ?? persona.id })}
                      options={[{ value: 'none', label: 'Not assigned' }, ...staff.data!.filter((staffMember) => staffMember.campusId === campus.id && staffMember.title.toLowerCase().includes('teacher')).map((staffMember) => ({ value: staffMember.id, label: staffMember.fullName }))]}
                    />
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      <span>Lead{assistantsOf(classGroup).length > 0 && <> · Assistants: <span className="text-ink">{assistantsOf(classGroup).map(lookups.staffName).join(', ')}</span></>}</span>
                      <button className="font-medium text-brand-700 hover:underline disabled:text-muted disabled:no-underline" disabled={!classGroup.classTeacherId} onClick={() => setAssisting(classGroup)}>{assistantsOf(classGroup).length ? 'Change assistants' : 'Add assistants'}</button>
                    </p>
                  </td>
                  <td className="hidden tabular-nums md:table-cell">{(students.data ?? []).filter((student) => student.classGroupId === classGroup.id).length}</td>
                  <td className="text-right"><Button variant="ghost" onClick={() => setRenaming(classGroup)}>Rename</Button></td>
                </tr>
              )} />
        </Card>
      ))}
      <p className="text-xs text-muted">Renaming a class changes how it is shown. Students' history stays linked to the class, so past records are unaffected.</p>
      {adding && <AddClassModal onClose={() => setAdding(false)} />}
      {renaming && <RenameModal classGroup={renaming} onClose={() => setRenaming(null)} />}
      {assisting && <AssistantsModal classGroup={assisting} current={assistantsOf(assisting)} onClose={() => setAssisting(null)} />}
    </div>
  );
}

/** One lead class teacher signs the report-card comment; assistants also take the register and see the class. */
/** One campus's classes. The class-teacher column isn't sortable: it is edited in place, and rows would jump. */
function ClassTable({ classGroups, pupilsIn, row }: { classGroups: ClassGroup[]; pupilsIn: (classGroup: ClassGroup) => number; row: (classGroup: ClassGroup) => ReactNode }) {
  const { sorted, header } = useSort(classGroups, {
    listed: (classGroup) => classGroups.indexOf(classGroup),
    class: (classGroup) => classGroup.displayName,
    // Ladder position (zero-padded so text order follows it), then arm: Creche before Nursery before Primary.
    level: (classGroup) => `${String((LEVEL_LADDER as readonly string[]).indexOf(classGroup.level)).padStart(2, '0')} ${classGroup.arm} ${classGroup.stream ?? ''}`,
    pupils: pupilsIn,
  }, { key: 'listed', direction: 'asc' });
  return (
    <Table>
      <thead><tr><SortHeader {...header('class')}>Class</SortHeader><SortHeader {...header('level')} className="hidden sm:table-cell">Level and arm</SortHeader><th>Class teachers</th><SortHeader {...header('pupils')} className="hidden md:table-cell">Pupils</SortHeader><th><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{sorted.map(row)}</tbody>
    </Table>
  );
}

function AssistantsModal({ classGroup, current, onClose }: { classGroup: ClassGroup; current: string[]; onClose: () => void }) {
  const persona = usePersona();
  const staff = useStaff();
  const save = useSetAssistantClassTeachers();
  const [picked, setPicked] = useState<string[]>(current);
  const eligible = (staff.data ?? []).filter((staffMember) => staffMember.id !== classGroup.classTeacherId && staffMember.employmentStatus === 'active' && (staffMember.campusId === classGroup.campusId || staffMember.alsoAt?.includes(classGroup.campusId)) && staffMember.title.toLowerCase().includes('teacher'));
  const toggle = (id: string) => setPicked((previous) => (previous.includes(id) ? previous.filter((pickedId) => pickedId !== id) : [...previous, id]));
  return (
    <Modal open title={`Assistant class teachers, ${classGroup.displayName}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={save.isPending} onClick={() => save.mutate({ classGroupId: classGroup.id, staffIds: picked, actorId: persona.staffId ?? persona.id }, { onSuccess: onClose })}>Save</Button></>}>
      <p className="text-sm text-muted">Assistants take the register and see the class like the lead. The lead class teacher alone writes the report-card comment.</p>
      <fieldset className="max-h-72 space-y-1 overflow-y-auto">
        <legend className="sr-only">Assistant class teachers</legend>
        {eligible.map((staffMember) => (
          <label key={staffMember.id} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-canvas">
            <input type="checkbox" className="size-4" checked={picked.includes(staffMember.id)} onChange={() => toggle(staffMember.id)} />
            <span className="text-sm"><span className="font-medium">{staffMember.fullName}</span> <span className="text-muted">· {staffMember.title}</span></span>
          </label>
        ))}
      </fieldset>
      <ErrorNote error={save.error} />
    </Modal>
  );
}

function AddClassModal({ onClose }: { onClose: () => void }) {
  const school = useSchool();
  const add = useAddClassGroup();
  const [campusId, setCampusId] = useState(school.data?.campuses[0]?.id ?? '');
  const [level, setLevel] = useState<string>('Nursery 2');
  const [arm, setArm] = useState('B');
  const [house, setHouse] = useState('');
  const [stream, setStream] = useState<SeniorStream>('Science');
  const senior = sectionOfLevel(level) === 'Senior Secondary';
  const subjects = subjectsFor(level, senior ? stream : undefined);
  const preview = `${classLabel(level, arm.trim().toUpperCase() || '?')}${house.trim() ? ` – ${house.trim()}` : ''}`;
  return (
    <Modal open title="Add a class" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={add.isPending} onClick={() => add.mutate({ campusId, level, arm, houseLabel: house, stream: senior ? stream : undefined }, { onSuccess: onClose })}>Add class</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Campus">{(id) => <Select id={id} value={campusId} onValueChange={setCampusId} options={(school.data?.campuses ?? []).map((campus) => ({ value: campus.id, label: campus.name }))} />}</Field>
        <Field label="Level">{(id) => <Select id={id} value={level} onValueChange={setLevel} options={LEVEL_LADDER.map((ladderLevel) => ({ value: ladderLevel, label: ladderLevel }))} />}</Field>
        <Field label="Arm" hint="A, B, C… or your own">{(id) => <Input id={id} value={arm} maxLength={3} onChange={(event) => setArm(event.target.value)} />}</Field>
        <Field label="Class or house name (optional)" hint="e.g. Sunshine, Emerald">{(id) => <Input id={id} value={house} onChange={(event) => setHouse(event.target.value)} />}</Field>
        {senior && <Field label="Stream" hint="Sets the elective subjects">{(id) => <Select id={id} value={stream} onValueChange={(value) => setStream(value as SeniorStream)} options={SENIOR_STREAMS.map((seniorStream) => ({ value: seniorStream, label: seniorStream }))} />}</Field>}
      </div>
      <p className="rounded-lg bg-canvas px-3 py-2 text-sm">Shown as <strong>{preview}</strong></p>
      <div className="text-sm">
        <p className="mb-1.5 text-muted">{subjects.length} subjects to start with (you can change who teaches each in Who teaches what):</p>
        <ul className="flex flex-wrap gap-1.5">{subjects.map((subject) => <li key={subject} className="rounded-md bg-canvas px-2 py-0.5 text-xs">{subject}</li>)}</ul>
      </div>
      <ErrorNote error={add.error} />
    </Modal>
  );
}

function RenameModal({ classGroup, onClose }: { classGroup: ClassGroup; onClose: () => void }) {
  const persona = usePersona();
  const update = useUpdateClassGroup();
  const [name, setName] = useState(classGroup.displayName);
  return (
    <Modal open title={`Rename ${classGroup.displayName}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={update.isPending} onClick={() => update.mutate({ id: classGroup.id, patch: { displayName: name }, actorId: persona.staffId ?? persona.id }, { onSuccess: onClose })}>Save</Button></>}>
      <Field label="Display name" hint="For example: Primary 1A – Excellent">{(id) => <Input id={id} value={name} onChange={(event) => setName(event.target.value)} />}</Field>
      <ErrorNote error={update.error} />
    </Modal>
  );
}

// Who teaches what -------------------------------------------------------------------------------------

function TeachingTab() {
  const lookups = useLookups();
  const classes = useClassGroups();
  const staff = useStaff();
  const teaching = useTeaching();
  const set = useSetSubjectTeacher();
  const assignAll = useAssignAllSubjects();
  const [classGroupId, setClassGroupId] = useState('');
  useEffect(() => { if (!classGroupId && classes.data?.[0]) setClassGroupId(classes.data[0].id); }, [classGroupId, classes.data]);
  if (classes.isLoading || staff.isLoading || teaching.isLoading || !lookups.ready) return <Loading />;
  const classGroup = classes.data!.find((candidate) => candidate.id === classGroupId);
  const teachers = staff.data!.filter((staffMember) => staffMember.title.toLowerCase().includes('teacher'));

  return (
    <Card>
      <CardHeader title="Subject teachers" subtitle="A teacher can teach several classes and subjects. The class teacher takes the daily register." action={
        <div className="w-64"><Select label="Class" value={classGroupId} onValueChange={setClassGroupId} options={classes.data!.map((classOption) => ({ value: classOption.id, label: classOption.displayName }))} /></div>
      } />
      {classGroup && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 text-sm">
          <span className="text-muted">Class teacher: <span className="font-medium text-ink">{classGroup.classTeacherId ? lookups.staffName(classGroup.classTeacherId) : 'not assigned'}</span>. In many schools the class teacher takes every subject.</span>
          <Button variant="secondary" disabled={!classGroup.classTeacherId} busy={assignAll.isPending} onClick={() => assignAll.mutate(classGroup.id)}>Class teacher takes all subjects</Button>
        </div>
      )}
      {classGroup && (
        <Table>
          <thead><tr><th>Subject</th><th>Teacher</th><th className="hidden md:table-cell">Also teaches</th></tr></thead>
          <tbody>
            {classGroup.subjects.map((subject) => {
              const current = teaching.data!.find((assignment) => assignment.classGroupId === classGroup.id && assignment.subject === subject)?.staffId ?? '';
              const elsewhere = teaching.data!.filter((assignment) => assignment.staffId === current && assignment.subject && assignment.classGroupId !== classGroup.id).length;
              return (
                <tr key={subject}>
                  <td className="font-medium">{subject}</td>
                  <td className="min-w-56">
                    <Select size="sm" label={`Teacher for ${subject}`} value={current || 'none'} disabled={set.isPending && set.variables?.classGroupId === classGroup.id && set.variables.subject === subject} onValueChange={(value) => set.mutate({ classGroupId: classGroup.id, subject, staffId: value === 'none' ? '' : value })}
                      options={[{ value: 'none', label: 'Vacant' }, ...teachers.map((teacher) => ({ value: teacher.id, label: teacher.fullName }))]} />
                  </td>
                  <td className="hidden text-muted md:table-cell">{current ? `${elsewhere} other class${elsewhere === 1 ? '' : 'es'}/subjects` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
      <ErrorNote error={set.error ?? assignAll.error} />
    </Card>
  );
}

// Term dates ---------------------------------------------------------------------------------------------

function CommunicationTab() {
  const school = useSchool();
  const save = useUpdateCommunicationHours();
  const [hours, setHours] = useState<CommunicationHours | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (school.data && !hours) setHours(structuredClone(school.data.communicationHours)); }, [school.data, hours]);
  if (!hours) return <Loading />;
  const times = Array.from({ length: 33 }, (_, index) => { const minutes = 6 * 60 + index * 30; return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`; });
  const update = (patch: Partial<CommunicationHours>) => { setSaved(false); setHours((communicationHours) => ({ ...communicationHours!, ...patch })); };
  return (
    <Card className="max-w-2xl space-y-5 p-5">
      <div>
        <h2 className="font-semibold">When parents can expect replies</h2>
        <p className="text-sm text-muted">Parents can write at any time. Outside these hours they are told when staff will see their message, and it is marked as sent outside hours. Emergency announcements and absence alerts are not affected.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="From">{(id) => <Select id={id} value={hours.startsAt} onValueChange={(value) => update({ startsAt: value })} options={times.map((time) => ({ value: time, label: time }))} />}</Field>
        <Field label="Until">{(id) => <Select id={id} value={hours.endsAt} onValueChange={(value) => update({ endsAt: value })} options={times.map((time) => ({ value: time, label: time }))} />}</Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Days</legend>
        <div className="flex flex-wrap gap-2">
          {DAY_NAMES.map((dayName, index) => {
            const on = hours.days.includes(index + 1);
            return (
              <button key={dayName} type="button" aria-pressed={on} onClick={() => update({ days: on ? hours.days.filter((day) => day !== index + 1) : [...hours.days, index + 1] })} className={clsx('min-h-10 rounded-lg border px-3 text-sm', on ? 'border-brand-700 bg-brand-700 text-white' : 'border-line bg-white hover:bg-canvas')}>
                {dayName.slice(0, 3)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <ErrorNote error={save.error} />
      <div className="flex items-center gap-3">
        <Button busy={save.isPending} onClick={() => save.mutate(hours, { onSuccess: () => setSaved(true) })}>Save hours</Button>
        {saved && <span role="status" className="text-sm text-ok">Saved</span>}
      </div>
    </Card>
  );
}

/** Roll-call and late times: one default per campus, and optional times for a section that starts differently. */
function AttendanceTimesTab() {
  const persona = usePersona();
  const school = useSchool();
  const classes = useClassGroups();
  const save = useUpdateAttendanceTimes();
  const [list, setList] = useState<AttendanceTimes[] | null>(null);
  useEffect(() => {
    if (school.data && !list) {
      const have = school.data.attendanceTimes;
      // Every campus gets a default row to edit, even if none was saved yet.
      setList([...have, ...school.data.campuses.filter((campus) => !have.some((attendanceTime) => attendanceTime.campusId === campus.id && attendanceTime.section === 'all')).map((campus) => ({ campusId: campus.id, section: 'all' as const, ...DEFAULT_ATTENDANCE_TIMES }))]);
    }
  }, [school.data, list]);
  if (!list || !school.data || classes.isLoading) return <Loading />;

  const row = (campusId: string, section: AttendanceTimes['section']) => list.find((attendanceTimes) => attendanceTimes.campusId === campusId && attendanceTimes.section === section);
  const set = (campusId: string, section: AttendanceTimes['section'], patch: Partial<AttendanceTimes> | null) =>
    setList((previous) => {
      const rest = previous!.filter((attendanceTimes) => !(attendanceTimes.campusId === campusId && attendanceTimes.section === section));
      if (patch === null) return rest;
      const base = previous!.find((attendanceTimes) => attendanceTimes.campusId === campusId && attendanceTimes.section === section) ?? { campusId, section, ...(row(campusId, 'all') ?? DEFAULT_ATTENDANCE_TIMES) };
      return [...rest, { ...base, ...patch }];
    });
  const timeInputs = (campusId: string, section: AttendanceTimes['section'], attendanceTimes: AttendanceTimes, label: string) => (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Roll call at">{(id) => <Input id={id} type="time" aria-label={`${label}: roll call at`} value={attendanceTimes.rollCallAt} onChange={(event) => set(campusId, section, { rollCallAt: event.target.value })} />}</Field>
      <Field label="Late after">{(id) => <Input id={id} type="time" aria-label={`${label}: late after`} value={attendanceTimes.lateAfter} onChange={(event) => set(campusId, section, { lateAfter: event.target.value })} />}</Field>
    </div>
  );

  return (
    <div className="max-w-3xl space-y-6">
      <p className="text-sm text-muted">Class teachers see these times on the register. A pupil whose card is scanned after the late time is marked late automatically; teachers can still change any mark before submitting.</p>
      {school.data.campuses.map((campus) => {
        const sections = [...new Set((classes.data ?? []).filter((classGroup) => classGroup.campusId === campus.id).map((classGroup) => classGroup.section))];
        const campusRow = row(campus.id, 'all')!;
        return (
          <Card key={campus.id}>
            <CardHeader title={campus.name} subtitle="Default for the whole campus" />
            <div className="space-y-5 p-5">
              {timeInputs(campus.id, 'all', campusRow, campus.name)}
              {sections.map((section) => {
                const own = row(campus.id, section);
                return (
                  <div key={section} className="space-y-3 border-t border-line pt-4">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <input type="checkbox" className="size-4" checked={!!own} onChange={(event) => set(campus.id, section, event.target.checked ? {} : null)} />
                      {section} has its own times
                    </label>
                    {own ? timeInputs(campus.id, section, own, `${campus.name}, ${section}`) : <p className="text-xs text-muted">Uses the campus times: roll call {campusRow.rollCallAt}, late after {campusRow.lateAfter}.</p>}
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
      <ErrorNote error={save.error} />
      <Button busy={save.isPending} onClick={() => save.mutate({ list, actorId: persona.staffId ?? persona.id })}>Save attendance times</Button>
    </div>
  );
}

function TermsTab() {
  const school = useSchool();
  const save = useUpdateTerms();
  const [terms, setTerms] = useState<AcademicSession['terms'] | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (school.data && !terms) setTerms(structuredClone(school.data.session.terms)); }, [school.data, terms]);
  if (!terms || !school.data) return <Loading />;

  const setDate = (index: number, path: 'startsOn' | 'endsOn' | 'breakStart' | 'breakEnd', value: string) => {
    setSaved(false);
    setTerms((previous) => {
      const next = structuredClone(previous!) as AcademicSession['terms'];
      const term: Term = next[index]!;
      if (path === 'breakStart') term.midTermBreak.startsOn = value;
      else if (path === 'breakEnd') term.midTermBreak.endsOn = value;
      else term[path] = value;
      return next;
    });
  };
  const weekdaysOnly = (isoDate: string) => [0, 6].includes(new Date(`${isoDate}T00:00:00Z`).getUTCDay());

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{school.data.session.name} session. Nigerian schools run three terms from September to July; set your own dates. Promotion happens after Third Term.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {terms.map((term, index) => (
          <Card key={term.sequence} className="space-y-3 p-5">
            <h3 className="font-semibold">{term.name}</h3>
            <Field label="Resumes">{(id) => <DatePicker id={id} value={term.startsOn} onChange={(value) => setDate(index, 'startsOn', value)} isDisabled={weekdaysOnly} disabledHint="Terms start on a weekday." />}</Field>
            <Field label="Mid-term break starts">{(id) => <DatePicker id={id} value={term.midTermBreak.startsOn} onChange={(value) => setDate(index, 'breakStart', value)} min={term.startsOn} max={term.endsOn} />}</Field>
            <Field label="Mid-term break ends">{(id) => <DatePicker id={id} value={term.midTermBreak.endsOn} onChange={(value) => setDate(index, 'breakEnd', value)} min={term.midTermBreak.startsOn} max={term.endsOn} />}</Field>
            <Field label="Vacates">{(id) => <DatePicker id={id} value={term.endsOn} onChange={(value) => setDate(index, 'endsOn', value)} min={term.startsOn} isDisabled={weekdaysOnly} disabledHint="Terms end on a weekday." />}</Field>
          </Card>
        ))}
      </div>
      <ErrorNote error={save.error} />
      <div className="flex items-center justify-end gap-3">
        {saved && <Badge tone="ok">Saved. The academic calendar is updated.</Badge>}
        <Button busy={save.isPending} onClick={() => save.mutate(terms, { onSuccess: () => setSaved(true) })}>Save term dates</Button>
      </div>
      <p className="text-xs text-muted">Current: {school.data.session.terms.map((term) => `${term.name} ${formatDate(term.startsOn, { day: 'numeric', month: 'short' })}–${formatDate(term.endsOn, { day: 'numeric', month: 'short' })}`).join(' · ')}</p>
    </div>
  );
}

// Grading -----------------------------------------------------------------------------------------------

function GradingTab() {
  const school = useSchool();
  const save = useUpdateAssessment();
  const [components, setComponents] = useState<AssessmentComponent[] | null>(null);
  const [bands, setBands] = useState<GradeBand[] | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (school.data && !components) {
      setComponents(structuredClone(school.data.assessment.components));
      setBands(structuredClone(school.data.assessment.bands));
    }
  }, [school.data, components]);
  if (!components || !bands) return <Loading />;
  const total = components.reduce((runningTotal, component) => runningTotal + component.max, 0);
  const edit = () => setSaved(false);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Assessment components" subtitle="Continuous assessment and exam. Must add up to 100." action={<Badge tone={total === 100 ? 'ok' : 'bad'}>Total {total}</Badge>} />
        <Table>
          <thead><tr><th>Component</th><th>Out of</th></tr></thead>
          <tbody>
            {components.map((component, index) => (
              <tr key={component.key}>
                <td><Input aria-label={`Name of ${component.label}`} value={component.label} onChange={(event) => { edit(); setComponents(components.map((currentComponent, componentIndex) => (componentIndex === index ? { ...currentComponent, label: event.target.value } : currentComponent))); }} /></td>
                <td className="w-28"><Input aria-label={`Maximum for ${component.label}`} inputMode="numeric" value={String(component.max)} onChange={(event) => { edit(); setComponents(components.map((currentComponent, componentIndex) => (componentIndex === index ? { ...currentComponent, max: Number(event.target.value.replace(/\D/g, '')) || 0 } : currentComponent))); }} /></td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <Card>
        <CardHeader title="Grade bands" subtitle="Remarks must be constructive" action={<Button variant="ghost" onClick={() => { edit(); setBands([...bands, { min: 0, grade: '', remark: '' }]); }}><Plus className="size-4" aria-hidden /> Add band</Button>} />
        <Table>
          <thead><tr><th>From</th><th>Grade</th><th>Remark</th><th><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>
            {bands.map((band, index) => (
              <tr key={index}>
                <td className="w-24"><Input aria-label="Minimum score" inputMode="numeric" value={String(band.min)} onChange={(event) => { edit(); setBands(bands.map((currentBand, bandIndex) => (bandIndex === index ? { ...currentBand, min: Number(event.target.value.replace(/\D/g, '')) || 0 } : currentBand))); }} /></td>
                <td className="w-20"><Input aria-label="Grade" value={band.grade} onChange={(event) => { edit(); setBands(bands.map((currentBand, bandIndex) => (bandIndex === index ? { ...currentBand, grade: event.target.value } : currentBand))); }} /></td>
                <td><Input aria-label="Remark" value={band.remark} onChange={(event) => { edit(); setBands(bands.map((currentBand, bandIndex) => (bandIndex === index ? { ...currentBand, remark: event.target.value } : currentBand))); }} /></td>
                <td className="w-12"><button className="rounded p-2 text-muted hover:bg-canvas" aria-label={`Remove band ${band.grade}`} onClick={() => { edit(); setBands(bands.filter((_, bandIndex) => bandIndex !== index)); }}><Trash2 className="size-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <div className="flex flex-wrap items-center justify-end gap-3 lg:col-span-2">
        <ErrorNote error={save.error} />
        {saved && <Badge tone="ok">Saved</Badge>}
        <Button busy={save.isPending} onClick={() => save.mutate({ components, bands }, { onSuccess: () => setSaved(true) })}>Save grading</Button>
      </div>
      <p className="text-xs text-muted lg:col-span-2">Changes apply to scores entered from now on. Published report cards are frozen and do not change.</p>
    </div>
  );
}
