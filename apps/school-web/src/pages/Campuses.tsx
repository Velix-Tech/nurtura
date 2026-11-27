import { useState } from 'react';
import { SortHeader, useSort } from '../components/sorting';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Loading, PageHeader, Select, Table, Textarea } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useCampusMoves, useCampusOverview, useClassGroups, useMoveStudentCampus, useSetStaffCampuses, useStaff, useStudents } from '../data/queries';
import { formatDate } from '../domain/dates';
import { usePersona } from '../session';

/** Proprietor's cross-campus operations (M22). */
export function CampusesPage() {
  const persona = usePersona();
  const lookups = useLookups();
  const overview = useCampusOverview();
  const moves = useCampusMoves();
  const students = useStudents({});
  const classes = useClassGroups(null);
  const staff = useStaff();
  const move = useMoveStudentCampus();
  const share = useSetStaffCampuses();
  const [studentId, setStudentId] = useState('');
  const [classId, setClassId] = useState('');
  const [reason, setReason] = useState('');
  const [staffId, setStaffId] = useState('');
  const place = (classGroupId: string, campusId: string) => `${lookups.className(classGroupId).split(' – ')[0]}, ${lookups.campusName(campusId)}`;
  const { sorted, header } = useSort(moves.data ?? [], {
    date: (pastMove) => pastMove.on,
    student: (pastMove) => pastMove.name,
    from: (pastMove) => place(pastMove.fromClass, pastMove.from),
    to: (pastMove) => place(pastMove.toClass, pastMove.to),
  }, { key: 'date', direction: 'desc' });
  if (persona.role !== 'proprietor') return <ErrorNote error={new Error('Cross-campus operations are for the proprietor.')} />;
  if (overview.isLoading || moves.isLoading || students.isLoading || classes.isLoading || staff.isLoading || !lookups.ready) return <Loading />;
  const selectedStudent = students.data!.find((student) => student.id === studentId) ?? students.data![0]!;
  const targets = classes.data!.filter((classGroup) => classGroup.campusId !== selectedStudent.campusId);
  const target = targets.find((candidate) => candidate.id === classId) ?? targets[0];
  const teachers = staff.data!.filter((staffMember) => staffMember.role === 'Teacher' && staffMember.employmentStatus !== 'ended');
  const member = teachers.find((teacher) => teacher.id === staffId) ?? teachers[0]!;
  const others = lookups.school!.campuses.filter((campus) => campus.id !== member.campusId);
  return (
    <>
      <PageHeader title="Campuses" subtitle="Run both campuses as one school: move students without creating a new record, and share staff across campuses." />
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        {overview.data!.map((campusOverview) => (
          <Card key={campusOverview.id} className="space-y-2 p-5">
            <p className="flex items-center justify-between font-semibold">{campusOverview.name}<Badge>{campusOverview.code}</Badge></p>
            <p className="text-sm text-muted">Head: {campusOverview.head} · {campusOverview.sections.join(', ')}</p>
            <dl className="grid grid-cols-3 gap-3 text-sm"><div><dt className="text-muted">Students</dt><dd className="text-lg font-semibold tabular-nums">{campusOverview.students}</dd></div><div><dt className="text-muted">Staff</dt><dd className="text-lg font-semibold tabular-nums">{campusOverview.staff}</dd></div><div><dt className="text-muted">Classes</dt><dd className="text-lg font-semibold tabular-nums">{campusOverview.classes}</dd></div></dl>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Move a student to the other campus</h2>
          <p className="text-sm text-muted">The student keeps their record, Student ID, fees statement and history. Their bus seat or boarding place on the old campus ends.</p>
          <Field label="Student">{(id) => <Select id={id} value={selectedStudent.id} onValueChange={(value) => { setStudentId(value); setClassId(''); }} options={students.data!.map((student) => ({ value: student.id, label: `${student.firstName} ${student.lastName} · ${lookups.className(student.classGroupId).split(' – ')[0]} · ${lookups.campusName(student.campusId)}` }))} />}</Field>
          <Field label="New class">{(id) => <Select id={id} value={target?.id ?? ''} onValueChange={setClassId} options={targets.map((targetOption) => ({ value: targetOption.id, label: `${targetOption.displayName} · ${lookups.campusName(targetOption.campusId)}` }))} />}</Field>
          <Field label="Reason">{(id) => <Textarea id={id} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />}</Field>
          <ErrorNote error={move.error} />
          <Button busy={move.isPending} disabled={!target} onClick={() => move.mutate({ studentId: selectedStudent.id, classGroupId: target!.id, reason, by: persona.staffId ?? persona.id }, { onSuccess: () => setReason('') })}>Move student</Button>
        </Card>
        <Card>
          <CardHeader title="Staff on more than one campus" />
          <ul className="divide-y divide-line">
            {staff.data!.filter((staffMember) => staffMember.alsoAt?.length).map((staffMember) => <li key={staffMember.id} className="px-5 py-3 text-sm"><span className="font-medium">{staffMember.fullName}</span> <span className="text-muted">· {staffMember.title} · home {lookups.campusName(staffMember.campusId)}, also {staffMember.alsoAt!.map(lookups.campusName).join(', ')}</span></li>)}
          </ul>
          <div className="flex flex-wrap items-end gap-2 border-t border-line p-5">
            <div className="min-w-[14rem] flex-1"><Field label="Teacher">{(id) => <Select id={id} value={member.id} onValueChange={setStaffId} options={teachers.map((teacher) => ({ value: teacher.id, label: `${teacher.fullName} · ${lookups.campusName(teacher.campusId)}` }))} />}</Field></div>
            {member.alsoAt?.length ? <Button variant="secondary" busy={share.isPending} onClick={() => share.mutate({ staffId: member.id, alsoAt: [] })}>Home campus only</Button> : <Button variant="secondary" busy={share.isPending} onClick={() => share.mutate({ staffId: member.id, alsoAt: others.map((other) => other.id) })}>Also works at {others.map((other) => other.name).join(', ')}</Button>}
          </div>
          <ErrorNote error={share.error} />
        </Card>
      </div>
      <Card className="mt-6">
        <CardHeader title="Campus moves" />
        {moves.data!.length === 0 ? <EmptyState title="No moves yet" /> : (
          <Table>
            <thead><tr><SortHeader {...header('date')}>Date</SortHeader><SortHeader {...header('student')}>Student</SortHeader><SortHeader {...header('from')}>From</SortHeader><SortHeader {...header('to')}>To</SortHeader><th className="hidden md:table-cell">Reason</th></tr></thead>
            <tbody>{sorted.map((pastMove) => <tr key={`${pastMove.studentId}|${pastMove.on}|${pastMove.toClass}`}><td>{formatDate(pastMove.on)}</td><td className="font-medium">{pastMove.name}</td><td>{place(pastMove.fromClass, pastMove.from)}</td><td>{place(pastMove.toClass, pastMove.to)}</td><td className="hidden md:table-cell">{pastMove.reason}</td></tr>)}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
