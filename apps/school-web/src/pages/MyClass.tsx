import { Link } from '@tanstack/react-router';
import { ClipboardCheck, FileText, PencilLine } from 'lucide-react';
import { Badge, Card, CardHeader, ErrorNote, Loading, PageHeader } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAssignments, useConversations, useSessions, useStudents } from '../data/queries';
import { formClassIds, subjectsTaught, teacherClassIds } from '../domain/access';
import { positionIn } from '../domain/calendar';
import { DEMO_TODAY, formatDate, formatTime } from '../domain/dates';
import { reachSummary } from '../domain/delivery';
import { usePersona } from '../session';

/** A teacher's home: every class they teach, whether as class teacher or subject teacher. */
export function MyClassPage() {
  const persona = usePersona();
  const lookups = useLookups();
  const classIds = teacherClassIds(persona);
  const forms = new Set(formClassIds(persona));
  const students = useStudents({ classGroupIds: classIds });
  const sessions = useSessions(DEMO_TODAY);
  const assignments = useAssignments({ classGroupIds: classIds });
  const inbox = useConversations({ staffId: persona.staffId });

  if (!lookups.ready || students.isLoading || sessions.isLoading || assignments.isLoading) return <Loading />;
  const error = students.error ?? sessions.error ?? assignments.error;
  if (error) return <ErrorNote error={error} />;
  const termPosition = lookups.school ? positionIn(lookups.school.session, DEMO_TODAY) : null;
  const awaitingReply = (inbox.data ?? []).filter((conversation) => conversation.messages.at(-1)?.authorType === 'guardian').length;

  return (
    <>
      <PageHeader
        title="My classes"
        subtitle={`${classIds.length} class${classIds.length > 1 ? 'es' : ''} · ${students.data!.length} pupils · ${formatDate(DEMO_TODAY, { weekday: 'long', day: 'numeric', month: 'long' })}${termPosition?.kind === 'in_term' ? ` · Week ${termPosition.week} of ${termPosition.term.name}` : ''}`}
        actions={awaitingReply > 0 && <Link to="/messages" className="inline-flex min-h-10 items-center rounded-lg border border-line bg-white px-4 text-sm font-semibold hover:bg-canvas">{awaitingReply} message{awaitingReply > 1 ? 's' : ''} awaiting reply</Link>}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {classIds.map((id) => {
          const isForm = forms.has(id);
          const subjects = subjectsTaught(persona, id);
          const pupils = students.data!.filter((student) => student.classGroupId === id).length;
          const session = sessions.data!.find((candidate) => candidate.classGroupId === id);
          // Class teachers see everything set for their class; subject teachers see their own subjects.
          const recent = assignments.data!.filter((assignment) => assignment.classGroupId === id && (isForm || subjects.includes(assignment.subject))).slice(0, 2);
          return (
            <Card key={id}>
              <CardHeader
                title={lookups.className(id)}
                subtitle={`${pupils} pupils · ${lookups.campusName(lookups.classGroup(id)?.campusId ?? '')}`}
                action={isForm ? <Badge tone="brand">Class teacher</Badge> : <Badge>Subject teacher</Badge>}
              />
              <div className="space-y-4 p-5">
                <p className="text-sm"><span className="text-muted">You teach: </span>{subjects.length ? subjects.join(', ') : 'No subjects assigned'}</p>
                {isForm && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-canvas px-4 py-3">
                    <span className="flex items-center gap-2 text-sm">
                      <ClipboardCheck className="size-4 text-brand-700" aria-hidden />
                      {session ? `Register submitted at ${formatTime(session.submittedAt)}` : "Today's register not yet taken"}
                    </span>
                    <Link to="/attendance" className="text-sm font-semibold text-brand-700 hover:underline">{session ? 'View' : 'Take register'}</Link>
                  </div>
                )}
                {recent.length > 0 && (
                  <ul className="space-y-1.5 text-sm">
                    {recent.map((assignment) => {
                      const reach = reachSummary(assignment);
                      return (
                        <li key={assignment.id} className="flex flex-wrap items-center justify-between gap-2">
                          <Link to="/assignments/$assignmentId" params={{ assignmentId: assignment.id }} className="hover:text-brand-700">{assignment.subject}: {assignment.title}</Link>
                          <span className="text-xs text-muted">{reach.acknowledged}/{reach.recipients} acknowledged</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2">
                  <Link to="/assignments/new" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800"><PencilLine className="size-4" aria-hidden /> New assignment</Link>
                  <Link to="/results" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold hover:bg-canvas"><FileText className="size-4" aria-hidden /> Enter scores</Link>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
