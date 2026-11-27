import clsx from 'clsx';
import { BadgeCheck, Flag, MapPin, Star, Users } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, InfoTip, Loading, Modal, PageHeader, Select, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import {
  useAddInterestNote, useClassGroups, useDecideSuggestion, useEligibleFor, useGuardian, useMarkInterest, useNominateForOpportunity, useNominations, useOpportunities,
  useOpportunitiesForStudent, useRecordOutcome, useReportOpportunity, useRespondNominationConsent, useShareInterest, useStaff, useStudents, useSubmitNomination,
  useTeaching, useWithdrawInterest, useWithdrawNomination,
} from '../data/queries';
import { OPPORTUNITY_CATEGORIES, type Nomination, type Opportunity, type OpportunityInterest, type Persona } from '../data/types';
import { can } from '../domain/access';
import { DEMO_TODAY, formatDate, formatTime } from '../domain/dates';
import { usePersona, useSession } from '../session';
import { GuideLink } from './Guide';

const NOMINATION_STATUS: Record<Nomination['status'], { label: string; tone: Tone }> = {
  suggested: { label: 'Suggested: waiting for the head', tone: 'brand' }, declined: { label: 'Not taken forward', tone: 'neutral' },
  awaiting_consent: { label: 'Waiting for parent', tone: 'warn' }, ready: { label: 'Parent agreed: register with organiser', tone: 'ok' }, submitted: { label: 'Registered', tone: 'info' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' }, consent_refused: { label: 'Parent declined', tone: 'neutral' },
};
const OUTCOME: Record<NonNullable<Nomination['outcome']>['result'], string> = { participated: 'Took part', finalist: 'Finalist', winner: 'Winner', not_selected: 'Not selected' };
const where = (opportunity: Opportunity) => (opportunity.geography.scope === 'national' ? 'National' : opportunity.geography.scope === 'state' ? `${opportunity.geography.state} State` : `${opportunity.geography.lga}, ${opportunity.geography.state}`);

export function OpportunitiesPage() {
  const persona = usePersona();
  if (persona.role === 'parent') return <ParentView persona={persona} />;
  if (persona.role === 'adult_student') return <StudentView studentId={persona.studentId!} />;
  return <StaffView persona={persona} />;
}

function OpportunitySummary({ opportunity }: { opportunity: Opportunity }) {
  return (
    <div className="space-y-1 text-sm">
      <p className="text-muted">{opportunity.category} · <MapPin className="inline size-3.5" aria-hidden /> {where(opportunity)} · ages {opportunity.ageMin}–{opportunity.ageMax}</p>
      <p>{opportunity.description}</p>
      <p className="text-muted">Deadline {formatDate(opportunity.deadline)} · event {formatDate(opportunity.eventDate)} · {opportunity.venue} · <span className="font-medium text-ink">{opportunity.cost}</span></p>
    </div>
  );
}

function StudentView({ studentId }: { studentId: string }) {
  const opportunities = useOpportunitiesForStudent(studentId);
  if (opportunities.isLoading) return <Loading />;
  return (
    <>
      <PageHeader title="Opportunities for you" subtitle="Verified competitions and programmes you are eligible for. Nominations go through your school: speak to your form teacher." />
      {opportunities.data!.length === 0 ? <EmptyState title="Nothing open right now" /> : <div className="grid gap-4 md:grid-cols-2">{opportunities.data!.map((opportunity) => <Card key={opportunity.id} className="space-y-2 p-5"><p className="font-semibold">{opportunity.title}</p><OpportunitySummary opportunity={opportunity} /></Card>)}</div>}
    </>
  );
}

function ParentView({ persona }: { persona: Persona }) {
  const nominations = useNominations({ guardianId: persona.guardianId });
  const opportunities = useOpportunities(null);
  const students = useStudents({});
  const guardian = useGuardian(persona.guardianId ?? '');
  const respond = useRespondNominationConsent();
  if (nominations.isLoading || opportunities.isLoading || students.isLoading || guardian.isLoading) return <Loading />;
  const name = (id: string) => students.data!.find((student) => student.id === id)?.firstName ?? 'Your child';
  return (
    <>
      <PageHeader title="Opportunities" subtitle="Events your child’s school would like them to take part in. The school asks you first and registers with the organiser itself; organisers never contact your child directly." />
      {nominations.data!.length === 0 ? <EmptyState title="No nominations yet" /> : (
        <div className="space-y-4">
          {nominations.data!.map((nomination) => {
            const opportunity = opportunities.data!.find((listing) => listing.id === nomination.opportunityId);
            if (!opportunity) return null;
            return (
              <Card key={nomination.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2"><p className="font-semibold">{name(nomination.studentId)} · {opportunity.title}</p><Badge tone={NOMINATION_STATUS[nomination.status].tone}>{nomination.outcome ? OUTCOME[nomination.outcome.result] : NOMINATION_STATUS[nomination.status].label}</Badge></div>
                <p className="text-sm text-muted">Organised by {opportunity.organiser.name} {opportunity.organiser.verified && <><BadgeCheck className="inline size-4 text-brand-700" aria-label="Verified" /> <InfoTip label="About verified organisers">Nurtura has checked that this organiser is genuine and has a named safeguarding contact.</InfoTip></>}</p>
                <OpportunitySummary opportunity={opportunity} />
                <p className="text-sm"><span className="font-medium">Why the school nominated {name(nomination.studentId)}:</span> {nomination.reason}</p>
                {nomination.status === 'awaiting_consent' && (
                  <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm">
                    <p>If you agree, the school registers {name(nomination.studentId)} with the organiser, giving only their name, age, class and school. No phone numbers or addresses. Safeguarding contact: {opportunity.organiser.safeguardingContact}.</p>
                    <div className="flex flex-wrap gap-2">
                      <Button busy={respond.isPending} onClick={() => respond.mutate({ id: nomination.id, guardianId: persona.guardianId!, grant: true })}>I give consent</Button>
                      <Button variant="secondary" busy={respond.isPending} onClick={() => respond.mutate({ id: nomination.id, guardianId: persona.guardianId!, grant: false })}>No, thank you</Button>
                    </div>
                  </div>
                )}
                {nomination.outcome?.note && <p className="text-sm text-muted">{nomination.outcome.note}</p>}
              </Card>
            );
          })}
        </div>
      )}
      <ErrorNote error={respond.error} />
    </>
  );
}

type Opp = NonNullable<ReturnType<typeof useOpportunities>['data']>[number];

function StaffView({ persona }: { persona: Persona }) {
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const opportunities = useOpportunities(scope);
  const [selected, setSelected] = useState<string | null>(null);
  const [past, setPast] = useState(false);
  const [category, setCategory] = useState('all');
  if (opportunities.isLoading) return <Loading />;
  const me = persona.staffId ?? persona.id;
  // Teachers see only what their head has shared with them: the right teachers are told, not everyone.
  const isTeacher = persona.role === 'teacher';
  const visible = opportunities.data!.filter((opportunity) => !isTeacher || opportunity.interests.some((interest) => interest.sharedWith.includes(me)));
  const inTab = visible.filter((opportunity) => (past ? opportunity.deadline < DEMO_TODAY : opportunity.deadline >= DEMO_TODAY));
  const list = inTab.filter((opportunity) => category === 'all' || opportunity.category === category);
  const categories = OPPORTUNITY_CATEGORIES.filter((categoryOption) => inTab.some((opportunity) => opportunity.category === categoryOption));
  const current = list.find((opportunity) => opportunity.id === selected) ?? list[0];
  return (
    <>
      <PageHeader
        title="Opportunities"
        actions={<GuideLink topic="opportunities" />}
        subtitle={isTeacher
          ? 'Events your principal or head mistress has asked you to consider. Discuss with the other teachers, then suggest students; the head decides and asks the parents.'
          : 'Verified events in your area. Mark the ones the school is interested in (no reply is needed for the rest). The head shares each with the right teachers, who suggest students. The school registers with the organiser itself.'}
      />
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card>
          <div role="tablist" aria-label="Open or past" className="flex gap-1 border-b border-line p-2">
            {([[false, 'Open'], [true, 'Past']] as const).map(([isPast, label]) => <button key={label} role="tab" aria-selected={past === isPast} onClick={() => { setPast(isPast); setSelected(null); }} className={clsx('min-h-9 flex-1 rounded-lg text-sm font-medium', past === isPast ? 'bg-brand-700 text-white' : 'hover:bg-canvas')}>{label}</button>)}
          </div>
          <div className="border-b border-line p-2"><Select label="Category" size="sm" value={category} onValueChange={(value) => { setCategory(value); setSelected(null); }} options={[{ value: 'all', label: `All categories (${inTab.length})` }, ...categories.map((categoryOption) => ({ value: categoryOption, label: `${categoryOption} (${inTab.filter((opportunity) => opportunity.category === categoryOption).length})` }))]} /></div>
          <ul className="divide-y divide-line">
            {list.length === 0 && <EmptyState title={isTeacher ? 'Nothing shared with you yet' : 'None'}>{isTeacher ? 'When the school is interested in an event, the head shares it with the teachers who should discuss it.' : undefined}</EmptyState>}
            {list.map((opportunity) => (
              <li key={opportunity.id}>
                <button onClick={() => setSelected(opportunity.id)} className={clsx('block w-full px-4 py-3 text-left hover:bg-canvas', current?.id === opportunity.id && 'bg-brand-50')}>
                  <span className="block font-medium">{opportunity.title}</span>
                  <span className="block text-xs text-muted">{opportunity.category} · {where(opportunity)} · deadline {formatDate(opportunity.deadline, { day: 'numeric', month: 'short' })}</span>
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    {opportunity.status === 'under_review' && <Badge tone="warn">Under review</Badge>}
                    {opportunity.interests.length > 0 && <Badge tone="ok">Interested</Badge>}
                    {opportunity.interests.some((interest) => interest.sharedWith.length > 0) && <Badge tone="info">Shared with teachers</Badge>}
                    {opportunity.nominated > 0 && <Badge>{opportunity.nominated} nominated</Badge>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="border-t border-line px-4 py-2 text-xs text-muted">Only verified organisers appear. Opportunities outside your area are hidden.</p>
        </Card>
        {current ? <OpportunityDetail key={current.id} opportunity={current} persona={persona} scope={scope} /> : <EmptyState title="Choose an opportunity" />}
      </div>
    </>
  );
}

function OpportunityDetail({ opportunity, persona, scope }: { opportunity: Opp; persona: Persona; scope: string | null }) {
  const lookups = useLookups();
  const [reporting, setReporting] = useState(false);
  const by = persona.staffId ?? persona.id;
  const open = opportunity.deadline >= DEMO_TODAY && opportunity.status === 'published';
  // A teacher only works on the campus whose head shared it with them.
  const campuses = persona.role === 'teacher' ? opportunity.interests.filter((interest) => interest.sharedWith.includes(by)).map((interest) => interest.campusId) : opportunity.campuses;
  return (
    <div className="space-y-6">
      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{opportunity.title}</h2>
            <p className="text-sm text-muted">{opportunity.organiser.name} · {opportunity.organiser.kind} {opportunity.organiser.verified && <span className="inline-flex items-center gap-1 text-brand-700"><BadgeCheck className="size-4" aria-hidden />Verified {opportunity.organiser.verifiedOn ? formatDate(opportunity.organiser.verifiedOn) : ''}<InfoTip label="About verified organisers">Nurtura has checked that this organiser is genuine and has a named safeguarding contact.</InfoTip></span>}</p>
          </div>
          <Button variant="ghost" onClick={() => setReporting(true)}><Flag className="size-4" aria-hidden /> Report</Button>
        </div>
        {opportunity.status === 'under_review' && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Reported and under review by Nurtura moderators. New nominations are paused.</p>}
        <OpportunitySummary opportunity={opportunity} />
        <p className="text-sm text-muted">For: {opportunity.levels.join(', ')} · Documents: {opportunity.documents.join(', ') || 'none'} · {opportunity.consentRequired ? 'Parent consent required' : 'No consent needed'} · Safeguarding contact: {opportunity.organiser.safeguardingContact}</p>
        <p className="rounded-lg bg-canvas px-3 py-2 text-xs text-muted">The school registers with the organiser directly. Nurtura does not send the organiser anything.</p>
      </Card>
      {campuses.length === 0 && <EmptyState title={`Not in ${scope ? lookups.campusName(scope) : 'your'}’s area`} />}
      {campuses.map((campus) => <CampusPanel key={campus} opportunity={opportunity} campusId={campus} persona={persona} open={open} showCampus={campuses.length > 1 || !scope} />)}
      {reporting && <ReportModal id={opportunity.id} by={by} onClose={() => setReporting(false)} />}
    </div>
  );
}

/** One campus's journey: interest → shared with teachers → discussion and suggestions → head approves → parents. */
function CampusPanel({ opportunity, campusId, persona, open, showCampus }: { opportunity: Opp; campusId: string; persona: Persona; open: boolean; showCampus: boolean }) {
  const lookups = useLookups();
  const nominations = useNominations({ opportunityId: opportunity.id });
  const eligible = useEligibleFor(opportunity.id, campusId);
  const students = useStudents({ campusId });
  const mark = useMarkInterest();
  const unmark = useWithdrawInterest();
  const decide = useDecideSuggestion();
  const submit = useSubmitNomination();
  const withdraw = useWithdrawNomination();
  const nominate = useNominateForOpportunity();
  const [sharing, setSharing] = useState(false);
  const [declining, setDeclining] = useState<Nomination | null>(null);
  const [outcomeFor, setOutcomeFor] = useState<Nomination | null>(null);
  const [shared, setShared] = useState<string[] | null>(null);
  const [studentId, setStudentId] = useState('');
  const [reason, setReason] = useState('');
  const by = persona.staffId ?? persona.id;
  if (nominations.isLoading || eligible.isLoading || students.isLoading || !lookups.ready) return <Card><Loading variant="inline" /></Card>;

  const interest = opportunity.interests.find((candidate) => candidate.campusId === campusId);
  const head = can(persona, 'opportunity.approve');
  const mayInterest = can(persona, 'opportunity.interest');
  const inGroup = !!interest?.sharedWith.includes(by);
  const name = (id: string) => { const student = students.data!.find((candidate) => candidate.id === id); return student ? `${student.firstName} ${student.lastName}` : 'Student'; };
  const campusNominations = nominations.data!.filter((nomination) => students.data!.some((student) => student.id === nomination.studentId));
  const taken = new Set(nominations.data!.filter((nomination) => !['withdrawn', 'declined'].includes(nomination.status)).map((nomination) => nomination.studentId));
  const pool = eligible.data!.filter((eligibleStudent) => !taken.has(eligibleStudent.studentId));
  const pick = pool.find((eligibleStudent) => eligibleStudent.studentId === studentId) ?? pool[0];
  const title = showCampus ? lookups.campusName(campusId) : 'Your school';

  if (!interest) {
    return (
      <Card className="space-y-3 p-5">
        <h3 className="font-semibold">{title}</h3>
        <p className="text-sm text-muted">Not marked. If the school would like its students to take part, say so; otherwise there is nothing to do.</p>
        {mayInterest && open && <Button busy={mark.isPending} onClick={() => mark.mutate({ opportunityId: opportunity.id, campusId, by })}><Star className="size-4" aria-hidden /> We’re interested</Button>}
        <ErrorNote error={mark.error} />
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title={<span className="flex flex-wrap items-center gap-2">{title} <Badge tone="ok">Interested</Badge></span>}
        subtitle={`Marked by ${lookups.staffName(interest.markedBy)} on ${formatDate(interest.markedAt)}`}
        action={mayInterest && campusNominations.every((nomination) => ['withdrawn', 'declined', 'consent_refused'].includes(nomination.status)) && <Button variant="ghost" busy={unmark.isPending} onClick={() => unmark.mutate({ id: interest.id, by })}>Withdraw interest</Button>}
      />
      <ErrorNote error={unmark.error} />

      <section className="space-y-2 border-b border-line px-5 py-4 text-sm">
        <h4 className="font-semibold">1 · Teachers asked to consider it</h4>
        {interest.sharedWith.length === 0 ? (
          <p className="text-muted">{head ? 'Choose the teachers who know the eligible students. They discuss it and suggest who could represent the school.' : 'Waiting for the principal or head mistress to share it with the right teachers.'}</p>
        ) : (
          <>
            <p>{interest.sharedWith.map(lookups.staffName).join(', ')} <span className="text-muted">· shared by {lookups.staffName(interest.sharedBy ?? '')} on {formatDate(interest.sharedAt ?? interest.markedAt)}</span></p>
            {interest.brief && <p className="rounded-lg bg-canvas px-3 py-2">“{interest.brief}”</p>}
          </>
        )}
        {head && open && <Button variant="secondary" onClick={() => setSharing(true)}><Users className="size-4" aria-hidden /> {interest.sharedWith.length ? 'Share with more teachers' : 'Share with teachers'}</Button>}
      </section>

      {interest.sharedWith.length > 0 && <Discussion interestId={interest.id} notes={interest.discussion} mayWrite={inGroup || head} />}

      <section className="space-y-3 px-5 py-4">
        <h4 className="text-sm font-semibold">3 · Students suggested and nominated</h4>
        {campusNominations.length === 0 ? <p className="text-sm text-muted">No students suggested yet.</p> : (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {campusNominations.map((nomination) => (
              <li key={nomination.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{name(nomination.studentId)}</p>
                  <p className="text-muted">{nomination.reason} · suggested by {lookups.staffName(nomination.nominatedBy)}</p>
                  {nomination.decisionNote && <p className="text-muted">Head’s note: {nomination.decisionNote}</p>}
                  {nomination.outcome && <p className="text-muted">Outcome: {OUTCOME[nomination.outcome.result]}{nomination.outcome.note ? ` · ${nomination.outcome.note}` : ''}{nomination.outcome.addedToPortfolio ? ' · added to portfolio' : ''}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={NOMINATION_STATUS[nomination.status].tone}>{nomination.outcome ? OUTCOME[nomination.outcome.result] : NOMINATION_STATUS[nomination.status].label}</Badge>
                  {head && nomination.status === 'suggested' && <><Button busy={decide.isPending} onClick={() => decide.mutate({ id: nomination.id, approve: true, note: '', by })}>Approve and ask the parent</Button><Button variant="ghost" onClick={() => setDeclining(nomination)}>Not this time</Button></>}
                  {head && nomination.status === 'ready' && <Button variant="secondary" busy={submit.isPending} onClick={() => submit.mutate({ id: nomination.id, by }, { onSuccess: setShared })}>Mark registered</Button>}
                  {head && nomination.status === 'submitted' && !nomination.outcome && opportunity.eventDate <= DEMO_TODAY && <Button variant="secondary" onClick={() => setOutcomeFor(nomination)}>Record outcome</Button>}
                  {(head || nomination.nominatedBy === by) && ['suggested', 'awaiting_consent', 'ready'].includes(nomination.status) && <Button variant="ghost" busy={withdraw.isPending} onClick={() => withdraw.mutate(nomination.id)}>Withdraw</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <ErrorNote error={decide.error ?? submit.error ?? withdraw.error} />
        {shared && <p role="status" className="rounded-lg bg-canvas px-3 py-2 text-sm">Recorded as registered. When registering, give the organiser only: {shared.join(' · ')}. Never phone numbers or addresses.</p>}
        {inGroup && open && (
          <div className="space-y-3 rounded-lg border border-dashed border-line p-4">
            <h5 className="text-sm font-semibold">Suggest a student to the head</h5>
            {pool.length === 0 ? <p className="text-sm text-muted">No other eligible students on this campus.</p> : (
              <>
                <Field label="Eligible student">{(id) => <Select id={id} value={pick?.studentId ?? ''} onValueChange={setStudentId} options={pool.map((eligibleStudent) => ({ value: eligibleStudent.studentId, label: `${name(eligibleStudent.studentId)} · ${eligibleStudent.reason}` }))} />}</Field>
                <Field label="Why this student?">{(id) => <Textarea id={id} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />}</Field>
                <ErrorNote error={nominate.error} />
                <Button busy={nominate.isPending} onClick={() => nominate.mutate({ opportunityId: opportunity.id, studentId: pick!.studentId, reason, by }, { onSuccess: () => setReason('') })}>Suggest to the head</Button>
                <p className="text-xs text-muted">Parents are not told until the principal or head mistress approves.</p>
              </>
            )}
          </div>
        )}
      </section>
      {sharing && <ShareModal interestId={interest.id} campusId={campusId} levels={opportunity.levels} already={interest.sharedWith} by={by} onClose={() => setSharing(false)} />}
      {declining && <DeclineModal nomination={declining} by={by} onClose={() => setDeclining(null)} />}
      {outcomeFor && <OutcomeModal nomination={outcomeFor} by={by} onClose={() => setOutcomeFor(null)} />}
    </Card>
  );
}

function Discussion({ interestId, notes, mayWrite }: { interestId: string; notes: OpportunityInterest['discussion']; mayWrite: boolean }) {
  const persona = usePersona();
  const lookups = useLookups();
  const post = useAddInterestNote();
  const [text, setText] = useState('');
  return (
    <section className="space-y-2 border-b border-line px-5 py-4 text-sm">
      <h4 className="font-semibold">2 · Teachers’ discussion</h4>
      {notes.length === 0 ? <p className="text-muted">No messages yet.</p> : (
        <ol className="space-y-2">{notes.map((note, index) => <li key={index} className="rounded-lg bg-canvas px-3 py-2"><p className="text-xs font-semibold">{lookups.staffName(note.by)} <span className="font-normal text-muted">· {formatDate(note.at)} {formatTime(note.at)}</span></p><p className="mt-0.5 whitespace-pre-line">{note.text}</p></li>)}</ol>
      )}
      {mayWrite && (
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); post.mutate({ id: interestId, text, by: persona.staffId ?? persona.id }, { onSuccess: () => setText('') }); }}>
          <label className="sr-only" htmlFor={`disc-${interestId}`}>Message to the teachers</label>
          <Textarea id={`disc-${interestId}`} rows={2} value={text} onChange={(event) => setText(event.target.value)} placeholder="Who could represent the school, and why?" className="flex-1" />
          <Button type="submit" disabled={!text.trim()} busy={post.isPending} className="self-end">Post</Button>
        </form>
      )}
      <ErrorNote error={post.error} />
    </section>
  );
}

/** The head picks the teachers to tell: those teaching the eligible levels are listed first. */
function ShareModal({ interestId, campusId, levels, already, by, onClose }: { interestId: string; campusId: string; levels: string[]; already: string[]; by: string; onClose: () => void }) {
  const staff = useStaff();
  const teaching = useTeaching();
  const classes = useClassGroups(campusId);
  const share = useShareInterest();
  const [picked, setPicked] = useState<string[]>([]);
  const [brief, setBrief] = useState('');
  if (staff.isLoading || teaching.isLoading || classes.isLoading) return <Modal open title="Share with teachers" onClose={onClose}><Loading variant="inline" /></Modal>;
  const levelClasses = new Set(classes.data!.filter((classGroup) => levels.includes(classGroup.level)).map((classGroup) => classGroup.id));
  const relevant = new Set(teaching.data!.filter((assignment) => levelClasses.has(assignment.classGroupId)).map((assignment) => assignment.staffId));
  const teachers = staff.data!
    .filter((staffMember) => staffMember.role === 'Teacher' && staffMember.hasLogin && staffMember.employmentStatus === 'active' && (staffMember.campusId === campusId || staffMember.alsoAt?.includes(campusId)) && !already.includes(staffMember.id))
    .sort((first, second) => Number(relevant.has(second.id)) - Number(relevant.has(first.id)) || first.fullName.localeCompare(second.fullName));
  const toggle = (id: string) => setPicked((previous) => (previous.includes(id) ? previous.filter((pickedId) => pickedId !== id) : [...previous, id]));
  return (
    <Modal open size="lg" title="Share with teachers" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={picked.length === 0} busy={share.isPending} onClick={() => share.mutate({ id: interestId, staffIds: picked, brief, by }, { onSuccess: onClose })}>Share with {picked.length || ''} teacher{picked.length === 1 ? '' : 's'}</Button></>}>
      <p className="text-sm text-muted">Only the teachers you choose see this. They discuss it and suggest students; you approve before any parent is told.</p>
      <Field label="What should they consider? (optional)">{(id) => <Textarea id={id} rows={2} value={brief} onChange={(event) => setBrief(event.target.value)} placeholder="e.g. We can send one team of three." />}</Field>
      <fieldset className="max-h-72 space-y-1 overflow-y-auto">
        <legend className="sr-only">Teachers</legend>
        {teachers.map((teacher) => (
          <label key={teacher.id} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-canvas">
            <input type="checkbox" className="size-4" checked={picked.includes(teacher.id)} onChange={() => toggle(teacher.id)} />
            <span className="text-sm"><span className="font-medium">{teacher.fullName}</span> <span className="text-muted">· {teacher.title}</span>{relevant.has(teacher.id) && <> <Badge tone="brand">Teaches eligible classes</Badge></>}</span>
          </label>
        ))}
      </fieldset>
      <ErrorNote error={share.error} />
    </Modal>
  );
}

function DeclineModal({ nomination, by, onClose }: { nomination: Nomination; by: string; onClose: () => void }) {
  const decide = useDecideSuggestion();
  const [note, setNote] = useState('');
  return (
    <Modal open title="Not this time" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={decide.isPending} onClick={() => decide.mutate({ id: nomination.id, approve: false, note, by }, { onSuccess: onClose })}>Send to the teacher</Button></>}>
      <p className="text-sm text-muted">The teacher who suggested this student sees your reason. The parent is not told about suggestions that are not taken forward.</p>
      <Field label="Reason">{(id) => <Textarea id={id} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      <ErrorNote error={decide.error} />
    </Modal>
  );
}

function OutcomeModal({ nomination, by, onClose }: { nomination: Nomination; by: string; onClose: () => void }) {
  const record = useRecordOutcome();
  const [result, setResult] = useState<NonNullable<Nomination['outcome']>['result']>('participated');
  const [note, setNote] = useState('');
  const [portfolio, setPortfolio] = useState(true);
  return (
    <Modal open title="Record the outcome" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={record.isPending} onClick={() => record.mutate({ id: nomination.id, result, note, addToPortfolio: portfolio, by }, { onSuccess: onClose })}>Save</Button></>}>
      <Field label="Result">{(id) => <Select id={id} value={result} onValueChange={(value) => setResult(value as typeof result)} options={Object.entries(OUTCOME).map(([value, label]) => ({ value, label }))} />}</Field>
      <Field label="Note">{(id) => <Textarea id={id} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={portfolio} onChange={(event) => setPortfolio(event.target.checked)} />Add to the student’s portfolio (sharing outside school still needs the parent’s agreement)</label>
      <ErrorNote error={record.error} />
    </Modal>
  );
}

function ReportModal({ id, by, onClose }: { id: string; by: string; onClose: () => void }) {
  const report = useReportOpportunity();
  const [reason, setReason] = useState('');
  return (
    <Modal open title="Report this opportunity" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" busy={report.isPending} onClick={() => report.mutate({ id, reason, by }, { onSuccess: onClose })}>Report</Button></>}>
      <p className="text-sm text-muted">For example: unexpected fees, requests to contact students directly, or doubts about the organiser. Nurtura moderators review every report; new nominations pause meanwhile.</p>
      <Field label="What is the concern?">{(fieldId) => <Textarea id={fieldId} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />}</Field>
      <ErrorNote error={report.error} />
    </Modal>
  );
}
