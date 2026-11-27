import { Link } from '@tanstack/react-router';
import { IdCard } from 'lucide-react';
import { useState } from 'react';
import { CardModal, PickupCard, StudentIdCard } from '../components/IdCard';
import { Avatar, Badge, Button, Card, ErrorNote, Loading, PageHeader } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAllLedger, useAssignments, useAttendance, useGuardian, useStudents } from '../data/queries';
import { ATTENDANCE_LABEL } from '../domain/attendance';
import { DEMO_TODAY, formatDate } from '../domain/dates';
import { balanceOf, formatNaira } from '../domain/money';
import { usePersona } from '../session';

export function ChildrenPage() {
  const persona = usePersona();
  const lookups = useLookups();
  const guardian = useGuardian(persona.guardianId ?? '');
  const ids = guardian.data?.studentIds ?? [];
  const students = useStudents({});
  const today = useAttendance({ from: DEMO_TODAY });
  const assignments = useAssignments({ studentIds: ids });
  const ledger = useAllLedger();
  const [card, setCard] = useState<'pickup' | string | null>(null);

  if (guardian.isLoading || students.isLoading || today.isLoading || assignments.isLoading || ledger.isLoading || !lookups.ready) return <Loading />;
  const error = guardian.error ?? students.error;
  if (error) return <ErrorNote error={error} />;
  const children = students.data!.filter((student) => ids.includes(student.id));

  return (
    <>
      <PageHeader
        title={`Welcome, ${persona.fullName.split(' ')[0]}`}
        subtitle={`${children.length} children at ${lookups.school?.name} · ${formatDate(DEMO_TODAY, { weekday: 'long', day: 'numeric', month: 'long' })}`}
        actions={<Button variant="secondary" onClick={() => setCard('pickup')}><IdCard className="size-4" aria-hidden /> My pickup card</Button>}
      />
      {card === 'pickup' && guardian.data && (
        <CardModal title="Your pickup card" onClose={() => setCard(null)}>
          <PickupCard guardian={guardian.data} children={children} schoolName={lookups.school?.name ?? ''} />
        </CardModal>
      )}
      {card && card !== 'pickup' && (() => {
        const child = children.find((candidate) => candidate.id === card);
        return child ? (
          <CardModal title={`${child.firstName}’s ID card`} onClose={() => setCard(null)}>
            <StudentIdCard student={child} schoolName={lookups.school?.name ?? ''} className={lookups.className(child.classGroupId)} campusName={lookups.campusName(child.campusId)} />
          </CardModal>
        ) : null;
      })()}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {children.map((child) => {
          const attendanceToday = today.data!.find((entry) => entry.studentId === child.id && entry.date === DEMO_TODAY);
          const toAcknowledge = assignments.data!.filter((assignment) => assignment.recipients.some((recipient) => recipient.studentId === child.id && !recipient.acknowledgedAt));
          const balance = balanceOf(ledger.data!.filter((ledgerEntry) => ledgerEntry.studentId === child.id));
          return (
            <Card key={child.id} className="p-5">
              <div className="flex items-center gap-3">
                <Avatar name={`${child.firstName} ${child.lastName}`} />
                <div>
                  <p className="font-semibold">{child.firstName} {child.lastName}</p>
                  <p className="text-sm text-muted">{lookups.className(child.classGroupId)} · {lookups.campusName(child.campusId)}</p>
                </div>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Today</dt>
                  <dd>{attendanceToday ? <Badge tone={attendanceToday.status === 'present' ? 'ok' : attendanceToday.status === 'absent' ? 'bad' : 'warn'}>{ATTENDANCE_LABEL[attendanceToday.status]}</Badge> : <span className="text-muted">Register not yet taken</span>}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Assignments to acknowledge</dt>
                  <dd><Link to="/assignments" className="font-medium text-brand-700 hover:underline">{toAcknowledge.length}</Link></dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Latest report card</dt>
                  <dd><Link to="/results" className="font-medium text-brand-700 hover:underline">View</Link></dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Fees outstanding</dt>
                  <dd><Link to="/fees" className="font-medium tabular-nums text-brand-700 hover:underline">{formatNaira(Math.max(0, balance))}</Link></dd>
                </div>
              </dl>
              <button onClick={() => setCard(child.id)} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"><IdCard className="size-4" aria-hidden /> ID card</button>
            </Card>
          );
        })}
      </div>
      <p className="mt-6 text-sm text-muted">Your children do not have Nurtura accounts. Everything the school shares about them comes to you.</p>
    </>
  );
}
