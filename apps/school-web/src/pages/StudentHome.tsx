import { Link } from '@tanstack/react-router';
import { Badge, Card, CardHeader, ErrorNote, Loading, PageHeader } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAnnouncements, useAssignments, useAttendance, useLedger, useReportCards, useStudent } from '../data/queries';
import { ATTENDANCE_LABEL, formatRate, summarise } from '../domain/attendance';
import { DEMO_TODAY, formatDate, previousSchoolDays } from '../domain/dates';
import { balanceOf, byTerm, formatNaira } from '../domain/money';
import { usePersona } from '../session';

/** Adult student's own dashboard: their records only, no administrative functions. */
export function StudentHomePage() {
  const persona = usePersona();
  const studentId = persona.studentId ?? '';
  const lookups = useLookups();
  const student = useStudent(studentId);
  const attendance = useAttendance({ studentId, from: previousSchoolDays(DEMO_TODAY, 10)[0] });
  const assignments = useAssignments({ studentIds: [studentId] });
  const cards = useReportCards(studentId);
  const ledger = useLedger(studentId);
  const news = useAnnouncements({ studentId });

  if (student.isLoading || attendance.isLoading || !lookups.ready) return <Loading />;
  if (student.error) return <ErrorNote error={student.error} />;
  const studentRecord = student.data!;
  const today = (attendance.data ?? []).find((entry) => entry.date === DEMO_TODAY);
  const summary = summarise(attendance.data ?? []);
  const balance = balanceOf(ledger.data ?? []);

  return (
    <>
      <PageHeader title={`Hello, ${studentRecord.firstName}`} subtitle={`${lookups.className(studentRecord.classGroupId)} · ${lookups.school?.currentTerm}`} />
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-muted">Today</p>
          <p className="mt-1">{today ? <Badge tone={today.status === 'present' ? 'ok' : today.status === 'absent' ? 'bad' : 'warn'}>{ATTENDANCE_LABEL[today.status]}</Badge> : <span className="text-sm">Register not yet taken</span>}</p>
          <p className="mt-2 text-xs text-muted">Last 10 school days: {formatRate(summary.attendanceRate)} attended</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted">Latest report card</p>
          <p className="mt-1 font-semibold">{cards.data?.[0] ? `${cards.data[0].term}, ${cards.data[0].session} · ${cards.data[0].average}%` : 'None yet'}</p>
          <Link to="/results" className="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline">View results</Link>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted">Fees outstanding</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatNaira(Math.max(0, balance))}</p>
          <Link to="/fees" className="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline">View statement</Link>
        </Card>
      </div>
      {lookups.school && (ledger.data ?? []).length > 0 && (
        <Card className="mt-6">
          <CardHeader title="Fees by term" subtitle="What was billed and paid for each term" action={<Link to="/fees" className="text-sm font-semibold text-brand-700 hover:underline">Full statement</Link>} />
          <ul className="divide-y divide-line">
            {byTerm(ledger.data!, lookups.school.session).map((termStatement) => (
              <li key={termStatement.term} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <span className="font-medium">{termStatement.term}</span>
                <span className="flex flex-wrap items-center gap-3 text-muted">
                  <span>Billed {formatNaira(termStatement.billedKobo)}</span>
                  <span>Paid {formatNaira(termStatement.creditedKobo)}</span>
                  {termStatement.balanceKobo > 0 ? <Badge tone="bad">{formatNaira(termStatement.balanceKobo)} owing</Badge> : <Badge tone="ok">Settled</Badge>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Assignments" />
          <ul className="divide-y divide-line">
            {(assignments.data ?? []).slice(0, 4).map((assignment) => (
              <li key={assignment.id} className="px-5 py-3 text-sm">
                <p className="font-medium">{assignment.subject}: {assignment.title}</p>
                <p className="text-muted">Due {formatDate(assignment.dueOn, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
              </li>
            ))}
            {(assignments.data ?? []).length === 0 && <li className="px-5 py-4 text-sm text-muted">No assignments right now.</li>}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Announcements" />
          <ul className="divide-y divide-line">
            {(news.data ?? []).slice(0, 3).map((announcement) => (
              <li key={announcement.id} className="px-5 py-3 text-sm"><p className="font-medium">{announcement.title}</p><p className="text-muted">{formatDate(announcement.publishedAt)}</p></li>
            ))}
          </ul>
        </Card>
      </div>
      <p className="mt-6 text-xs text-muted">While you're enrolled, your parent or guardian keeps receiving school notifications about you and remains responsible for consent to school activities.</p>
    </>
  );
}
