import { Link, useParams } from '@tanstack/react-router';
import { ArrowRightLeft, IdCard, Printer, ScanLine, Search, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { SortHeader, useSort } from '../components/sorting';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorNote, InfoTip, Input, Loading, Modal, PageHeader, Select, Stat, Table } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAttendance, useCardHolder, useClassGroups, useGuardians, useLedger, useReportCards, useStudent, useStudents, useTeaching } from '../data/queries';
import { CardScanner } from '../components/CardScanner';
import { CardModal, StudentIdCard } from '../components/IdCard';
import { InvoiceHistory } from '../components/InvoiceHistory';
import type { CardScan } from '../domain/idcard';
import { ReportCardView } from '../components/ReportCardView';
import { can, canSeeStudentFees, isLeader, navFor, teacherClassIds } from '../domain/access';
import { ATTENDANCE_LABEL, formatRate, summarise } from '../domain/attendance';
import { ageOn, DEMO_TODAY, formatDate, previousSchoolDays } from '../domain/dates';
import { balanceOf, feeState, formatNaira } from '../domain/money';
import { usePersona, useSession } from '../session';

export const NURTURA_ID_HINT = 'The ID Nurtura gives each student, printed on their ID card and in its QR code. Scan or type it to find the student; it is not a password.';

export function StudentsPage() {
  const persona = usePersona();
  const { campusId } = useSession();
  const lookups = useLookups();
  const myClasses = persona.role === 'teacher' ? teacherClassIds(persona) : null;
  const [classGroupId, setClassGroupId] = useState<string>('');
  const [query, setQuery] = useState('');
  const allClasses = useClassGroups(campusId);
  const classes = myClasses ? (allClasses.data ?? []).filter((classGroup) => myClasses.includes(classGroup.id)) : (allClasses.data ?? []);
  const students = useStudents({ campusId: myClasses ? null : campusId, classGroupId: classGroupId || null, classGroupIds: myClasses ?? undefined, searchText: query });
  const [checking, setChecking] = useState(false);
  // Last name first reproduces the list's own order (surname, then first name).
  const { sorted, header } = useSort(students.data ?? [], {
    name: (student) => `${student.lastName} ${student.firstName}`,
    className: (student) => lookups.className(student.classGroupId),
    campus: (student) => lookups.campusName(student.campusId),
    age: (student) => ageOn(student.dateOfBirth, DEMO_TODAY),
  }, { key: 'name', direction: 'asc' });

  return (
    <>
      <PageHeader
        title="Students"
        subtitle={myClasses ? `Your ${myClasses.length} class${myClasses.length > 1 ? 'es' : ''}` : campusId ? lookups.campusName(campusId) : 'All campuses'}
        actions={<Button variant="secondary" onClick={() => setChecking(true)}><ScanLine className="size-4" aria-hidden /> Check a card</Button>}
      />
      {checking && <CheckCardModal onClose={() => setChecking(false)} />}
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <label className="relative min-w-60 flex-1">
            <span className="sr-only">Search students</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, Nurtura ID or admission number" className="pl-9" />
          </label>
          {classes.length > 1 && (
            <label className="w-full sm:w-64">
              <span className="sr-only">Class</span>
              <Select
                label="Class"
                value={classGroupId || 'all'}
                onValueChange={(value) => setClassGroupId(value === 'all' ? '' : value)}
                options={[{ value: 'all', label: myClasses ? 'All my classes' : 'All classes' }, ...classes.map((classGroup) => ({ value: classGroup.id, label: classGroup.displayName }))]}
              />
            </label>
          )}
        </div>
        <ErrorNote error={students.error} />
        {students.isLoading ? (
          <Loading variant="inline" />
        ) : students.data!.length === 0 ? (
          <EmptyState title="No students match">Try a different name or clear the class filter.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <SortHeader {...header('name')}>Student</SortHeader>
                <th><span className="inline-flex items-center gap-1">Nurtura ID <InfoTip label="About Nurtura ID">{NURTURA_ID_HINT}</InfoTip></span></th>
                <SortHeader {...header('className')}>Class</SortHeader>
                <SortHeader {...header('campus')} className="hidden md:table-cell">Campus</SortHeader>
                <SortHeader {...header('age')} className="hidden sm:table-cell">Age</SortHeader>
              </tr>
            </thead>
            <tbody>
              {sorted.map((student) => (
                <tr key={student.id} className="hover:bg-canvas">
                  <td>
                    <Link to="/students/$studentId" params={{ studentId: student.id }} className="flex items-center gap-3 font-medium hover:text-brand-700">
                      <Avatar name={`${student.firstName} ${student.lastName}`} size="sm" />
                      {student.firstName} {student.lastName}
                    </Link>
                  </td>
                  <td className="font-mono text-xs">{student.nurturaId}</td>
                  <td>{lookups.className(student.classGroupId)}</td>
                  <td className="hidden text-muted md:table-cell">{lookups.campusName(student.campusId)}</td>
                  <td className="hidden tabular-nums sm:table-cell">{ageOn(student.dateOfBirth, DEMO_TODAY)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {students.data && <p className="border-t border-line px-5 py-3 text-xs text-muted">{students.data.length} students</p>}
      </Card>
    </>
  );
}

/** Identify a student card or check a parent's pickup card at the gate. */
function CheckCardModal({ onClose }: { onClose: () => void }) {
  const lookups = useLookups();
  const [scan, setScan] = useState<CardScan | null>(null);
  const holder = useCardHolder(scan);
  return (
    <Modal open title="Check a card" onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <p className="text-sm text-muted">Scan a student ID card or a parent’s pickup card, or type the student ID.</p>
      <CardScanner onScan={setScan} />
      {holder.isFetching && <Loading variant="inline" label="Checking the card…" />}
      <ErrorNote error={holder.error} />
      {holder.data?.kind === 'student' && (
        <div className="flex items-center gap-3 rounded-xl border border-line p-4">
          <Avatar name={`${holder.data.student.firstName} ${holder.data.student.lastName}`} />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">{holder.data.student.firstName} {holder.data.student.lastName}</p>
            <p className="text-muted">{lookups.className(holder.data.student.classGroupId)} · {lookups.campusName(holder.data.student.campusId)}</p>
            {holder.data.student.status !== 'active' && <Badge tone="warn">No longer enrolled</Badge>}
          </div>
          <Link to="/students/$studentId" params={{ studentId: holder.data.student.id }} onClick={onClose} className="text-sm font-semibold text-brand-700 hover:underline">Open record</Link>
        </div>
      )}
      {holder.data?.kind === 'pickup' && (
        <div className="space-y-2 rounded-xl border border-ok/40 bg-green-50 p-4 text-sm">
          <p className="font-semibold">{holder.data.guardian.fullName} <span className="font-normal text-muted">· {holder.data.guardian.relationship} · {holder.data.guardian.phone}</span></p>
          <p>Authorised to collect:</p>
          <ul className="list-disc pl-5">{holder.data.children.map((child) => <li key={child.id}>{child.firstName} {child.lastName} · {lookups.className(child.classGroupId)}</li>)}</ul>
          <p className="text-xs text-muted">Compare the person with the card before releasing a child. If in doubt, call the number on the school’s records.</p>
        </div>
      )}
    </Modal>
  );
}

export function StudentProfilePage() {
  const { studentId = '' } = useParams({ strict: false });
  const persona = usePersona();
  const lookups = useLookups();
  const student = useStudent(studentId);
  const guardians = useGuardians(studentId);
  const attendance = useAttendance({ studentId, from: previousSchoolDays(DEMO_TODAY, 10)[0] });
  const ledger = useLedger(studentId);
  const cards = useReportCards(studentId);
  const teaching = useTeaching();
  const [openCard, setOpenCard] = useState<string | null>(null);
  const [idCard, setIdCard] = useState(false);

  if (student.isLoading || guardians.isLoading || attendance.isLoading || !lookups.ready) return <Loading />;
  if (student.error) return <ErrorNote error={student.error} />;
  const studentRecord = student.data!;
  const summary = summarise(attendance.data ?? []);
  const age = ageOn(studentRecord.dateOfBirth, DEMO_TODAY);
  const recent = [...(attendance.data ?? [])].sort((first, second) => second.date.localeCompare(first.date)).slice(0, 10);
  const classGroup = lookups.classGroup(studentRecord.classGroupId);
  const classRows = (teaching.data ?? []).filter((assignment) => assignment.classGroupId === studentRecord.classGroupId);
  const showFees = canSeeStudentFees(persona, studentRecord.classGroupId);
  // Religion is sensitive personal data: leadership and the proprietor only.
  const seesSensitive = isLeader(persona) || persona.role === 'proprietor';
  const mayTransfer = studentRecord.status === 'active' && navFor(persona.role).some((navItem) => navItem.key === 'transfers');
  const fullName = [studentRecord.firstName, studentRecord.middleName, studentRecord.lastName].filter(Boolean).join(' ');
  const formTeachers = classRows.filter((classRow) => classRow.kind === 'class_teacher').sort((first, second) => Number(second.staffId === classGroup?.classTeacherId) - Number(first.staffId === classGroup?.classTeacherId));

  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-3"><Avatar name={`${studentRecord.firstName} ${studentRecord.lastName}`} /> {fullName}</span>}
        subtitle={`${lookups.className(studentRecord.classGroupId)} · ${lookups.campusName(studentRecord.campusId)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {age >= 18 ? <Badge tone="info">18+ · eligible for an adult-student account (M9)</Badge> : <Badge>Under 18 · no account; parents act for them</Badge>}
            <span className="flex flex-wrap gap-2 print:hidden">
              <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" aria-hidden /> Print record</Button>
              {can(persona, 'students.print_id') && <Button variant="secondary" onClick={() => setIdCard(true)}><IdCard className="size-4" aria-hidden /> ID card</Button>}
              {mayTransfer && <Link to="/transfers" search={{ studentId: studentRecord.id }} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-semibold hover:bg-canvas"><ArrowRightLeft className="size-4" aria-hidden /> Transfer</Link>}
            </span>
          </div>
        }
      />
      <p className="mb-4 hidden text-xs text-muted print:block">{lookups.school?.name} · student record printed {formatDate(DEMO_TODAY)}</p>
      {idCard && (
        <CardModal title={`ID card, ${studentRecord.firstName} ${studentRecord.lastName}`} onClose={() => setIdCard(false)}>
          <StudentIdCard student={studentRecord} schoolName={lookups.school?.name ?? ''} className={lookups.className(studentRecord.classGroupId)} campusName={lookups.campusName(studentRecord.campusId)} />
        </CardModal>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Nurtura Student ID" value={<span className="font-mono text-lg">{studentRecord.nurturaId}</span>} hint="Not a login credential" />
        <Stat label="Admission number" value={<span className="text-lg">{studentRecord.admissionNo}</span>} />
        <Stat label="Date of birth" value={<span className="text-lg">{formatDate(studentRecord.dateOfBirth)}</span>} hint={`Age ${age}`} />
        <Stat label="Attendance, last 10 days" value={summary.total ? formatRate(summary.attendanceRate) : '—'} hint={`${summary.absent} absent · ${summary.late} late`} />
      </div>
      {seesSensitive && (studentRecord.religion || studentRecord.denomination) && (
        <p className="mt-3 text-sm text-muted">Religion: <span className="text-ink">{[studentRecord.religion, studentRecord.denomination].filter(Boolean).join(' · ')}</span> <span className="text-xs">(visible to school leadership only)</span></p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Subjects and teachers"
            subtitle={formTeachers.length ? `Form teacher${formTeachers.length > 1 ? 's' : ''}: ${formTeachers.map((formTeacher) => lookups.staffName(formTeacher.staffId) + (formTeacher.staffId === classGroup?.classTeacherId ? '' : ' (assistant)')).join(', ')}` : 'No form teacher yet'}
          />
          <Table>
            <thead><tr><th>Subject</th><th>Teacher</th></tr></thead>
            <tbody>
              {(classGroup?.subjects ?? []).map((subject) => {
                const staffId = classRows.find((classRow) => classRow.subject === subject)?.staffId;
                return (
                  <tr key={subject}>
                    <td className="font-medium">{subject}</td>
                    <td>{!staffId ? <Badge tone="warn">Vacant</Badge> : can(persona, 'staff.view') ? <Link to="/staff/$staffId" params={{ staffId }} className="hover:text-brand-700">{lookups.staffName(staffId)}</Link> : lookups.staffName(staffId)}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
        <Card className="h-fit pb-8">
          <CardHeader title="Parents and guardians" subtitle="All communication about this child goes to them" />
          <ul className="divide-y divide-line">
            {guardians.data!.map((guardian) => (
              <li key={guardian.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <span>
                  <span className="font-medium">{guardian.fullName}</span> <span className="text-sm text-muted">· {guardian.relationship}</span>
                  <span className="block text-sm text-muted">{guardian.phone}{guardian.email ? ` · ${guardian.email}` : ''}</span>
                </span>
                {guardian.hasApp ? <Badge tone="ok"><Smartphone className="size-3" aria-hidden /> Uses the app</Badge> : <Badge>SMS only</Badge>}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Recent attendance" subtitle="Point-in-time roll calls" />
          <ul className="divide-y divide-line">
            {recent.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                <span>{formatDate(entry.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <Badge tone={entry.status === 'present' ? 'ok' : entry.status === 'late' ? 'warn' : entry.status === 'absent' ? 'bad' : 'info'}>{ATTENDANCE_LABEL[entry.status]}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Report cards" subtitle="Published, frozen snapshots" />
          {(cards.data ?? []).length === 0 ? (
            <EmptyState title="No report cards yet" />
          ) : (
            <ul className="divide-y divide-line">
              {cards.data!.map((card) => (
                <li key={card.id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <span><span className="font-medium">{card.term}, {card.session}</span><span className="block text-muted">{card.className} · average {card.average}%</span></span>
                  <Button variant="ghost" onClick={() => setOpenCard(card.id)}>View</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {openCard && cards.data && (
          <Modal open size="xl" title="Report card" onClose={() => setOpenCard(null)}>
            <ReportCardView card={cards.data.find((card) => card.id === openCard)!} student={studentRecord} schoolName={lookups.school?.name ?? ''} />
          </Modal>
        )}
        {showFees && ledger.data && lookups.school && (
          <Card className="lg:col-span-2">
            <CardHeader
              title="Invoices and payments"
              subtitle="Every term billed and paid, so nothing is missed"
              action={
                <span className="flex items-center gap-2 text-sm">
                  <span className="text-muted">Outstanding</span>
                  <span className="text-lg font-semibold tabular-nums">{formatNaira(Math.max(0, balanceOf(ledger.data)))}</span>
                  <Badge tone={feeState(ledger.data) === 'paid' ? 'ok' : feeState(ledger.data) === 'unpaid' ? 'bad' : 'warn'}>{feeState(ledger.data).replace('_', ' ')}</Badge>
                </span>
              }
            />
            <InvoiceHistory entries={ledger.data} session={lookups.school.session} />
          </Card>
        )}
      </div>
    </>
  );
}
