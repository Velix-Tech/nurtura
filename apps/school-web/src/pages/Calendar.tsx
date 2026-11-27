import clsx from 'clsx';
import { GraduationCap } from 'lucide-react';
import { Badge, Card, CardHeader, ErrorNote, Loading, PageHeader, Table } from '../components/ui';
import { useClassGroups, useSchool } from '../data/queries';
import type { AcademicSession, Term } from '../data/types';
import { nextSessionName, positionIn, promotionFor } from '../domain/calendar';
import { DEMO_TODAY, formatDate } from '../domain/dates';
import { usePersona, useSession } from '../session';

const long = (isoDate: string) => formatDate(isoDate, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const TERM_COLOUR = ['bg-brand-600', 'bg-brand-500', 'bg-brand-800'] as const;
/** Position of a date within a term, as a percentage of the term's length. */
const share = (term: Term, isoDate: string) => ((Date.parse(isoDate) - Date.parse(term.startsOn)) / (Date.parse(term.endsOn) - Date.parse(term.startsOn))) * 100;

export function CalendarPage() {
  const persona = usePersona();
  const { campusId } = useSession();
  const school = useSchool();
  const classes = useClassGroups(persona.role === 'parent' ? null : campusId);
  if (school.isLoading || classes.isLoading) return <Loading />;
  if (school.error) return <ErrorNote error={school.error} />;
  const session = school.data!.session;
  const nextName = nextSessionName(session.name);

  return (
    <>
      <PageHeader
        title="Academic calendar"
        subtitle={`${session.name} session · ${formatDate(session.startsOn, { month: 'long', year: 'numeric' })} to ${formatDate(session.endsOn, { month: 'long', year: 'numeric' })} · three terms`}
      />
      <NowCard session={session} />
      <Card className="mt-6">
        <CardHeader title="The school year at a glance" subtitle="Terms, mid-term breaks and holidays" />
        <Timeline session={session} />
      </Card>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {session.terms.map((term) => <TermCard key={term.sequence} term={term} />)}
      </div>

      <Card className="mt-6">
        <CardHeader
          title={`End of session: promotion to ${nextName}`}
          subtitle={`After Third Term results, students who meet the school's promotion criteria move up a class. The ${nextName} session starts ${long(session.nextSessionStartsOn)}.`}
          action={persona.role !== 'parent' && <Badge>Promotion runs at session rollover · Planned</Badge>}
        />
        {persona.role === 'parent' ? (
          <p className="px-5 py-4 text-sm text-muted">If promoted, your children start their next class in September. The school confirms each child's promotion with their Third Term report card.</p>
        ) : (
          <>
            <Table>
              <thead>
                <tr><th>Class now ({session.name})</th><th>Next session ({nextName})</th><th className="hidden md:table-cell">Note</th></tr>
              </thead>
              <tbody>
                {classes.data!.map((classGroup) => {
                  const step = promotionFor(classGroup);
                  return (
                    <tr key={classGroup.id}>
                      <td className="font-medium">{classGroup.displayName}</td>
                      <td>{step.to ? step.to : <span className="inline-flex items-center gap-1.5 font-medium text-brand-700"><GraduationCap className="size-4" aria-hidden /> Graduates</span>}</td>
                      <td className="hidden text-muted md:table-cell">{step.note ?? 'Students not promoted repeat the class'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <p className="border-t border-line px-5 py-3 text-xs text-muted">Class names and arms can be changed for the new session. Every student's history in their old class is kept.</p>
          </>
        )}
      </Card>
    </>
  );
}

function NowCard({ session }: { session: AcademicSession }) {
  const calendarPosition = positionIn(session, DEMO_TODAY);
  const next = calendarPosition.kind === 'in_term' ? session.terms.find((term) => term.sequence === calendarPosition.term.sequence + 1) : undefined;
  return (
    <Card className="grid gap-4 p-5 sm:grid-cols-3">
      <div>
        <p className="text-sm text-muted">Today</p>
        <p className="mt-1 text-lg font-semibold">
          {calendarPosition.kind === 'in_term' ? `${calendarPosition.term.name}, week ${calendarPosition.week} of ${calendarPosition.weeks}` : calendarPosition.kind === 'mid_term_break' ? `${calendarPosition.term.name} mid-term break` : 'School holiday'}
        </p>
      </div>
      <div>
        <p className="text-sm text-muted">{calendarPosition.kind === 'in_term' ? 'Term ends' : 'School resumes'}</p>
        <p className="mt-1 text-lg font-semibold">
          {calendarPosition.kind === 'in_term' ? long(calendarPosition.term.endsOn) : calendarPosition.kind === 'mid_term_break' ? long(calendarPosition.resumesOn) : long(calendarPosition.nextStartsOn)}
        </p>
        {calendarPosition.kind === 'in_term' && <p className="text-xs text-muted">{calendarPosition.daysLeft} days to go</p>}
      </div>
      <div>
        <p className="text-sm text-muted">Next</p>
        <p className="mt-1 text-lg font-semibold">
          {next ? `${next.name} resumes ${formatDate(next.startsOn, { day: 'numeric', month: 'short' })}` : `New session ${formatDate(session.nextSessionStartsOn, { month: 'long', year: 'numeric' })}`}
        </p>
      </div>
    </Card>
  );
}

function Timeline({ session }: { session: AcademicSession }) {
  const sessionStart = Date.parse(session.startsOn);
  const span = Date.parse(session.endsOn) - sessionStart;
  const asPercent = (isoDate: string) => ((Date.parse(isoDate) - sessionStart) / span) * 100;
  const months: string[] = [];
  for (let date = new Date(`${session.startsOn.slice(0, 7)}-01T00:00:00Z`); date.toISOString().slice(0, 10) <= session.endsOn; date.setUTCMonth(date.getUTCMonth() + 1)) {
    months.push(date.toISOString().slice(0, 10));
  }
  const today = asPercent(DEMO_TODAY);

  return (
    <div className="px-5 py-6">
      <div className="relative h-12 rounded-lg bg-canvas" role="img" aria-label="Session timeline: three terms separated by holidays">
        {session.terms.map((term, index) => (
          <div key={term.sequence} className={clsx('absolute inset-y-0 rounded-md', TERM_COLOUR[index])} style={{ left: `${asPercent(term.startsOn)}%`, width: `${asPercent(term.endsOn) - asPercent(term.startsOn)}%` }}>
            <span className="absolute inset-0 hidden items-center justify-center text-xs font-semibold text-white sm:flex">{term.name}</span>
            <span
              className="absolute bottom-1 h-1.5 rounded-full bg-brand-200"
              style={{ left: `${share(term, term.midTermBreak.startsOn)}%`, width: `${share(term, term.midTermBreak.endsOn) - share(term, term.midTermBreak.startsOn)}%` }}
              title="Mid-term break"
            />
          </div>
        ))}
        {today >= 0 && today <= 100 && (
          <div className="absolute -inset-y-2 w-0.5 bg-amber-500" style={{ left: `${today}%` }}>
            <span className="absolute -top-5 -translate-x-1/2 rounded bg-amber-500 px-1.5 text-[10px] font-semibold whitespace-nowrap text-white">Today</span>
          </div>
        )}
      </div>
      <div className="relative mt-2 h-5 text-xs text-muted">
        {months.map((month, index) => (
          <span key={month} className={clsx('absolute -translate-x-1/2 first:translate-x-0', index % 2 === 1 && 'hidden sm:block')} style={{ left: `${Math.max(0, asPercent(month))}%` }}>
            {formatDate(month, { month: 'short' })}
          </span>
        ))}
      </div>
      <p className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-brand-600" /> Term</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-brand-200" /> Mid-term break</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded border border-line bg-canvas" /> Holiday</span>
      </p>
    </div>
  );
}

function TermCard({ term }: { term: Term }) {
  const current = DEMO_TODAY >= term.startsOn && DEMO_TODAY <= term.endsOn;
  const past = DEMO_TODAY > term.endsOn;
  return (
    <Card className={clsx('p-5', current && 'ring-2 ring-brand-600')}>
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{term.name}</h3>
        {current ? <Badge tone="brand">Current</Badge> : past ? <Badge>Ended</Badge> : <Badge tone="info">Upcoming</Badge>}
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-muted">Resumes</dt><dd>{long(term.startsOn)}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted">Mid-term break</dt><dd>{formatDate(term.midTermBreak.startsOn, { day: 'numeric', month: 'short' })} – {formatDate(term.midTermBreak.endsOn, { day: 'numeric', month: 'short' })}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted">Vacates</dt><dd>{long(term.endsOn)}</dd></div>
      </dl>
      {term.sequence === 3 && <p className="mt-3 text-xs text-muted">Promotion decisions follow Third Term results.</p>}
    </Card>
  );
}
