import { Link } from '@tanstack/react-router';
import { SortHeader, useSort } from '../components/sorting';
import { Card, CardHeader, ErrorNote, Loading, PageHeader, Stat, Table, Badge } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAllLedger, useAttendance, useClassGroups, useEvidence, useSessions, useStudents } from '../data/queries';
import { can } from '../domain/access';
import { formatRate, summarise } from '../domain/attendance';
import { positionIn } from '../domain/calendar';
import { DEMO_TODAY, formatDate, formatTime, previousSchoolDays } from '../domain/dates';
import { formatNaira } from '../domain/money';
import { usePersona, useSession } from '../session';

export function OverviewPage() {
  const persona = usePersona();
  const { campusId } = useSession();
  const lookups = useLookups();
  const students = useStudents({ campusId });
  const classes = useClassGroups(campusId);
  const from = previousSchoolDays(DEMO_TODAY, 10)[0]!;
  const attendance = useAttendance({ campusId, from });
  const sessions = useSessions(DEMO_TODAY);
  const ledger = useAllLedger();
  const evidence = useEvidence({ status: 'submitted' });
  const submitted = new Map((sessions.data ?? []).map((session) => [session.classGroupId, session]));
  const registerSort = useSort(classes.data ?? [], {
    listed: (classGroup) => classes.data?.indexOf(classGroup),
    class: (classGroup) => classGroup.displayName,
    teacher: (classGroup) => lookups.staffName(classGroup.classTeacherId),
    // Not-yet-submitted ranks above every submission time, so it leads when sorted high to low.
    status: (classGroup) => { const registerSession = submitted.get(classGroup.id); return registerSession ? Date.parse(registerSession.submittedAt) : Number.MAX_SAFE_INTEGER; },
  }, { key: 'listed', direction: 'asc' });

  if (!lookups.ready || students.isLoading || classes.isLoading || attendance.isLoading || sessions.isLoading) return <Loading />;
  const error = students.error ?? classes.error ?? attendance.error ?? sessions.error;
  if (error) return <ErrorNote error={error} />;

  const studentIds = new Set(students.data!.map((student) => student.id));
  const today = summarise(attendance.data!.filter((entry) => entry.date === DEMO_TODAY));
  const pendingRegisters = classes.data!.filter((classGroup) => !submitted.has(classGroup.id));
  const days = [...previousSchoolDays(DEMO_TODAY, 9), DEMO_TODAY];
  const trend = days.map((day) => ({ date: day, ...summarise(attendance.data!.filter((entry) => entry.date === day)) }));
  const showFees = can(persona, 'fees.view_school');
  const scopedLedger = (ledger.data ?? []).filter((ledgerEntry) => studentIds.has(ledgerEntry.studentId));
  const billed = scopedLedger.filter((ledgerEntry) => ledgerEntry.kind === 'invoice').reduce((total, ledgerEntry) => total + ledgerEntry.amountKobo, 0);
  const collected = -scopedLedger.filter((ledgerEntry) => ledgerEntry.kind === 'payment').reduce((total, ledgerEntry) => total + ledgerEntry.amountKobo, 0);
  const awaiting = (evidence.data ?? []).filter((paymentEvidence) => studentIds.has(paymentEvidence.studentId));
  const scopeLabel = campusId ? lookups.campusName(campusId) : 'All campuses';
  const termPosition = lookups.school ? positionIn(lookups.school.session, DEMO_TODAY) : null;
  const termNote = termPosition?.kind === 'in_term' ? `Week ${termPosition.week} of ${termPosition.weeks}, ${termPosition.term.name}` : termPosition?.kind === 'mid_term_break' ? 'Mid-term break' : lookups.school?.currentTerm;

  return (
    <>
      <PageHeader title={`Good morning, ${persona.fullName.split(' ')[0]}`} subtitle={`${scopeLabel} · ${formatDate(DEMO_TODAY, { weekday: 'long', day: 'numeric', month: 'long' })} · ${termNote}`} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Students enrolled" value={students.data!.length} hint={`${classes.data!.length} classes`} />
        <Stat label="Attendance today" value={today.total ? formatRate(today.attendanceRate) : '—'} hint={`${today.absent} absent · ${today.late} late · from submitted registers`} />
        <Stat label="Registers not yet submitted" value={pendingRegisters.length} tone={pendingRegisters.length ? 'warn' : 'ok'} hint={pendingRegisters.length ? 'See list below' : 'All registers in'} />
        {showFees ? (
          <Stat label="Payments awaiting confirmation" value={awaiting.length} tone={awaiting.length ? 'warn' : 'ok'} hint="Evidence submitted by parents" />
        ) : (
          <Stat label="Absences today" value={today.absent} />
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader title="Today's registers" subtitle="A register records a point-in-time roll call, not continuous presence." />
          <Table>
            <thead>
              <tr><SortHeader {...registerSort.header('class')}>Class</SortHeader><SortHeader {...registerSort.header('teacher')}>Teacher</SortHeader><SortHeader {...registerSort.header('status')}>Status</SortHeader></tr>
            </thead>
            <tbody>
              {registerSort.sorted.map((classGroup) => {
                const registerSession = submitted.get(classGroup.id);
                return (
                  <tr key={classGroup.id}>
                    <td className="font-medium">{classGroup.displayName}</td>
                    <td className="text-muted">{lookups.staffName(classGroup.classTeacherId)}</td>
                    <td>{registerSession ? <Badge tone="ok">Submitted {formatTime(registerSession.submittedAt)}</Badge> : <Badge tone="warn">Not yet submitted</Badge>}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>

        <Card className="xl:col-span-2 h-fit pb-16">
          <CardHeader title="Attendance, last 10 school days" subtitle="Present or late, as a share of students marked" />
          <ul className="space-y-2 px-5 py-4">
            {trend.map((trendDay) => (
              <li key={trendDay.date} className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-3 text-sm">
                <span className="text-muted">{formatDate(trendDay.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <span className="h-2 overflow-hidden rounded-full bg-canvas">
                  <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.round(trendDay.attendanceRate * 100)}%` }} />
                </span>
                <span className="text-right tabular-nums">{trendDay.total ? formatRate(trendDay.attendanceRate) : '—'}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {showFees && (
        <Card className="mt-6">
          <CardHeader title={`Fees, ${lookups.school?.currentTerm}`} subtitle="Confirmed by the bursar against the school's bank account" action={<Link to="/fees" className="text-sm font-medium text-brand-700 hover:underline">Open fees</Link>} />
          <div className="grid gap-4 p-5 sm:grid-cols-3">
            <Stat label="Billed" value={formatNaira(billed)} />
            <Stat label="Collected (confirmed)" value={formatNaira(collected)} hint={billed ? `${Math.round((collected / billed) * 100)}% of billed` : undefined} tone="ok" />
            <Stat label="Outstanding" value={formatNaira(billed - collected)} tone="warn" />
          </div>
        </Card>
      )}
    </>
  );
}
