import { Link, useParams } from '@tanstack/react-router';
import { Phone } from 'lucide-react';
import { SortHeader, useSort } from '../components/sorting';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorNote, InfoTip, Loading, PageHeader, Stat, Table } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAssignAllSubjects, useAttendance, useClassGroups, useSessions, useStaff, useStudents, useTeaching } from '../data/queries';
import type { AttendanceEntry, ClassGroup, Student, TeachingAssignment } from '../data/types';
import { can } from '../domain/access';
import { ATTENDANCE_LABEL, formatRate, summarise } from '../domain/attendance';
import { ageOn, DEMO_TODAY, formatTime } from '../domain/dates';
import { usePersona, useSession } from '../session';
import { NURTURA_ID_HINT } from './Students';

/** Who teaches each subject in a class, and whether the class teacher takes them all. */
function subjectTeachers(classGroup: ClassGroup, teaching: TeachingAssignment[]) {
  const rows = classGroup.subjects.map((subject) => ({ subject, staffId: teaching.find((teachingAssignment) => teachingAssignment.classGroupId === classGroup.id && teachingAssignment.subject === subject)?.staffId ?? '' }));
  const allByClassTeacher = !!classGroup.classTeacherId && rows.every((row) => row.staffId === classGroup.classTeacherId);
  const others = new Set(rows.map((row) => row.staffId).filter((id) => id && id !== classGroup.classTeacherId));
  return { rows, allByClassTeacher, otherTeachers: others.size, vacant: rows.filter((row) => !row.staffId).length };
}

export function ClassesPage() {
  const persona = usePersona();
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const lookups = useLookups();
  const classes = useClassGroups(scope);
  const students = useStudents({ campusId: scope });
  const teaching = useTeaching();
  const sessions = useSessions(DEMO_TODAY);
  if (!can(persona, 'classes.view')) return <ErrorNote error={new Error('Only school leadership can view all classes.')} />;
  if (classes.isLoading || students.isLoading || teaching.isLoading || !lookups.ready) return <Loading />;

  const campuses = lookups.school!.campuses.filter((campus) => !scope || campus.id === scope);
  return (
    <>
      <PageHeader title="Classes" subtitle={`${classes.data!.length} classes · ${students.data!.length} students · ${lookups.school!.session.name} session`} />
      {campuses.map((campus) => (
        <section key={campus.id} className="mb-8">
          <h2 className="mb-3 text-sm font-semibold text-muted">{campus.name}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {classes.data!.filter((classGroup) => classGroup.campusId === campus.id).map((classGroup) => {
              const pupils = students.data!.filter((student) => student.classGroupId === classGroup.id).length;
              const subjectCover = subjectTeachers(classGroup, teaching.data!);
              const registerSession = sessions.data?.find((session) => session.classGroupId === classGroup.id);
              return (
                <Link key={classGroup.id} to="/classes/$classId" params={{ classId: classGroup.id }} className="block rounded-xl border border-line bg-white p-5 hover:border-brand-200 hover:shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold">{classGroup.displayName}</h3>
                    <span className="text-sm tabular-nums text-muted">{pupils} pupils</span>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-sm">
                    {classGroup.classTeacherId ? <><Avatar name={lookups.staffName(classGroup.classTeacherId)} size="sm" /><span><span className="font-medium">{lookups.staffName(classGroup.classTeacherId)}</span><span className="block text-xs text-muted">Class teacher</span></span></> : <Badge tone="warn">No class teacher</Badge>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {subjectCover.allByClassTeacher ? <Badge tone="ok">Class teacher takes all subjects</Badge> : <Badge>{subjectCover.otherTeachers + (subjectCover.rows.some((row) => row.staffId === classGroup.classTeacherId) ? 1 : 0)} teachers</Badge>}
                    {subjectCover.vacant > 0 && <Badge tone="warn">{subjectCover.vacant} subject{subjectCover.vacant > 1 ? 's' : ''} without a teacher</Badge>}
                    {registerSession ? <Badge tone="ok">Register {formatTime(registerSession.submittedAt)}</Badge> : <Badge tone="warn">Register not yet taken</Badge>}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

export function ClassDetailPage() {
  const { classId = '' } = useParams({ strict: false });
  const persona = usePersona();
  const lookups = useLookups();
  const students = useStudents({ classGroupId: classId });
  const teaching = useTeaching();
  const staff = useStaff();
  const today = useAttendance({ from: DEMO_TODAY });
  const assignAll = useAssignAllSubjects();
  const classGroup = lookups.classGroup(classId);
  if (students.isLoading || teaching.isLoading || staff.isLoading || !lookups.ready) return <Loading />;
  if (!classGroup) return <ErrorNote error={new Error('Class not found')} />;

  const subjectCover = subjectTeachers(classGroup, teaching.data!);
  // Lead class teacher first, then any assistants.
  const formTeachers = teaching.data!
    .filter((assignment) => assignment.classGroupId === classGroup.id && assignment.kind === 'class_teacher')
    .sort((first, second) => Number(second.staffId === classGroup.classTeacherId) - Number(first.staffId === classGroup.classTeacherId))
    .map((assignment) => staff.data!.find((staffMember) => staffMember.id === assignment.staffId))
    .filter((staffMember) => !!staffMember);
  const entries = (today.data ?? []).filter((entry) => entry.classGroupId === classId && entry.date === DEMO_TODAY);
  const summary = summarise(entries);
  const girls = students.data!.filter((student) => student.sex === 'F').length;

  return (
    <>
      <PageHeader title={classGroup.displayName} subtitle={`${lookups.campusName(classGroup.campusId)} · ${classGroup.section} · ${lookups.school!.session.name} session`} actions={<Link to="/classes" className="text-sm font-medium text-brand-700 hover:underline">All classes</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Pupils" value={students.data!.length} hint={`${girls} girls · ${students.data!.length - girls} boys`} />
        <Stat label="Attendance today" value={entries.length ? formatRate(summary.attendanceRate) : '—'} hint={entries.length ? `${summary.absent} absent · ${summary.late} late` : 'Register not yet taken'} />
        <Stat label="Subjects" value={classGroup.subjects.length} hint={subjectCover.allByClassTeacher ? 'All taught by the class teacher' : `${subjectCover.otherTeachers} subject teacher${subjectCover.otherTeachers === 1 ? '' : 's'}`} />
        <Stat label="Without a teacher" value={subjectCover.vacant} tone={subjectCover.vacant ? 'warn' : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2 h-fit pb-2">
          <CardHeader title={formTeachers.length > 1 ? 'Form teachers' : 'Form teacher'} />
          {formTeachers.length ? (
            <ul className="divide-y divide-line">
              {formTeachers.map((teacher) => {
                const otherClasses = teaching.data!.filter((assignment) => assignment.staffId === teacher.id && assignment.kind === 'class_teacher' && assignment.classGroupId !== classGroup.id).map((assignment) => lookups.className(assignment.classGroupId));
                return (
                  <li key={teacher.id} className="space-y-2 p-5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <Link to="/staff/$staffId" params={{ staffId: teacher.id }} className="flex items-center gap-3 hover:text-brand-700">
                        <Avatar name={teacher.fullName} />
                        <span><span className="font-semibold">{teacher.fullName}</span><span className="block text-muted">{teacher.title}</span></span>
                      </Link>
                      <Badge tone={teacher.id === classGroup.classTeacherId ? 'brand' : 'neutral'}>{teacher.id === classGroup.classTeacherId ? 'Lead' : 'Assistant'}</Badge>
                    </div>
                    <p className="flex items-center gap-2 text-muted"><Phone className="size-4" aria-hidden /> {teacher.phone}</p>
                    {otherClasses.length > 0 && <p className="rounded-lg bg-canvas px-3 py-2">Also form teacher of {otherClasses.join(', ')}.</p>}
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="No class teacher yet">Assign one in School settings → Classes.</EmptyState>}
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader
            title="Subjects and teachers"
            action={!subjectCover.allByClassTeacher && classGroup.classTeacherId && can(persona, 'staff.manage') && <Button variant="secondary" busy={assignAll.isPending} onClick={() => assignAll.mutate(classGroup.id)}>Class teacher takes all subjects</Button>}
          />
          <Table>
            <thead><tr><th>Subject ({classGroup.subjects.length})</th><th>Teacher</th></tr></thead>
            <tbody>
              {subjectCover.rows.map((row) => (
                <tr key={row.subject}>
                  <td className="font-medium">{row.subject}</td>
                  <td>{row.staffId ? <Link to="/staff/$staffId" params={{ staffId: row.staffId }} className="hover:text-brand-700">{lookups.staffName(row.staffId)}{row.staffId === classGroup.classTeacherId && <span className="ml-2 text-xs text-muted">(class teacher)</span>}</Link> : <Badge tone="warn">Vacant</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <ErrorNote error={assignAll.error} />
        </Card>
      </div>

      <ClassStudents students={students.data!} entries={entries} />
    </>
  );
}

/** The class list with today's register mark for each student. */
function ClassStudents({ students, entries }: { students: Student[]; entries: AttendanceEntry[] }) {
  const entryFor = (studentId: string) => entries.find((candidate) => candidate.studentId === studentId);
  // Last name first reproduces the list's own order (surname, then first name).
  const { sorted, header } = useSort(students, {
    name: (student) => `${student.lastName} ${student.firstName}`,
    age: (student) => ageOn(student.dateOfBirth, DEMO_TODAY),
    today: (student) => entryFor(student.id)?.status,
  }, { key: 'name', direction: 'asc' });
  return (
    <Card className="mt-6">
      <CardHeader title="Students" subtitle={`${students.length} enrolled`} />
      <Table>
        <thead>
          <tr>
            <SortHeader {...header('name')}>Student</SortHeader>
            <th className="hidden sm:table-cell"><span className="inline-flex items-center gap-1">Nurtura ID <InfoTip label="About Nurtura ID">{NURTURA_ID_HINT}</InfoTip></span></th>
            <SortHeader {...header('age')} className="hidden md:table-cell">Age</SortHeader>
            <SortHeader {...header('today')}>Today</SortHeader>
          </tr>
        </thead>
        <tbody>
          {sorted.map((student) => {
            const entry = entryFor(student.id);
            return (
              <tr key={student.id} className="hover:bg-canvas">
                <td><Link to="/students/$studentId" params={{ studentId: student.id }} className="flex items-center gap-3 font-medium hover:text-brand-700"><Avatar name={`${student.firstName} ${student.lastName}`} size="sm" />{student.firstName} {student.lastName}</Link></td>
                <td className="hidden font-mono text-xs sm:table-cell">{student.nurturaId}</td>
                <td className="hidden tabular-nums md:table-cell">{ageOn(student.dateOfBirth, DEMO_TODAY)}</td>
                <td>{entry ? <Badge tone={entry.status === 'present' ? 'ok' : entry.status === 'absent' ? 'bad' : entry.status === 'late' ? 'warn' : 'info'}>{ATTENDANCE_LABEL[entry.status]}</Badge> : <span className="text-xs text-muted">Not yet</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </Card>
  );
}
