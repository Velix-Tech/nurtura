import clsx from 'clsx';
import { ArrowLeft, ArrowUpCircle, CalendarClock, Check, CheckCheck, Clock, Flag, PenSquare, ShieldCheck } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { DatePicker } from '../components/DatePicker';
import { SortHeader, useSort } from '../components/sorting';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Select, Stat, Table, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import {
  useAssignConversation, useCancelMeeting, useCommunicationReport, useConversations, useEscalateConversation, useGuardian, useMarkRead, useMeetings,
  useMessageableStaff, useReportConversation, useRequestMeeting, useResolveConversation, useRespondMeeting, useSendMessage, useStaff, useStartConversation, useStudents,
} from '../data/queries';
import type { CommunicationHours, Conversation, MeetingRequest, Persona, Student } from '../data/types';
import { can } from '../domain/access';
import { isSchoolDay } from '../domain/calendar';
import { awaitingSchool, DAY_NAMES, nextOpening, withinHours } from '../domain/communication';
import { DEMO_TODAY, formatDate, formatTime, nextSchoolDays } from '../domain/dates';
import { usePersona, useSession } from '../session';

type TabKey = 'conversations' | 'meetings' | 'overview';

/** "07:30–16:30, Monday to Friday" */
export function hoursLabel(communicationHours: CommunicationHours): string {
  const days = communicationHours.days.length === 5 && communicationHours.days.every((day, index) => day === index + 1) ? 'Monday to Friday' : communicationHours.days.map((day) => DAY_NAMES[day - 1]).join(', ');
  return `${communicationHours.startsAt}–${communicationHours.endsAt}, ${days}`;
}

function useInbox(persona: Persona) {
  const asGuardian = useConversations({ guardianId: persona.guardianId });
  const asStaff = useConversations({ staffId: persona.staffId });
  // Leadership also handle messages addressed to the school office for their campus (all campuses for the proprietor).
  const asOffice = useConversations({ officeCampusId: can(persona, 'messages.office') ? persona.campusId : undefined });
  if (persona.role === 'parent') return asGuardian;
  const data = [...(asStaff.data ?? []), ...(can(persona, 'messages.office') ? asOffice.data ?? [] : [])]
    .sort((first, second) => (second.messages.at(-1)?.sentAt ?? '').localeCompare(first.messages.at(-1)?.sentAt ?? ''));
  return { data: [...new Map(data.map((conversation) => [conversation.id, conversation])).values()], isLoading: asStaff.isLoading || asOffice.isLoading, error: asStaff.error ?? asOffice.error };
}

export function MessagesPage() {
  const persona = usePersona();
  const lookups = useLookups();
  const leader = can(persona, 'messages.office');
  const [tab, setTab] = useState<TabKey>('conversations');
  const tabs: { key: TabKey; label: string }[] = [
    { key: 'conversations', label: 'Conversations' },
    { key: 'meetings', label: 'Meeting requests' },
    ...(leader ? [{ key: 'overview' as const, label: 'Response overview' }] : []),
  ];
  if (!lookups.ready) return <Loading />;
  const hours = lookups.school!.communicationHours;

  return (
    <>
      <PageHeader title="Messages" subtitle={`Between parents and school staff, always about a named child. School communication hours: ${hoursLabel(hours)}.`} />
      <div role="tablist" aria-label="Messages sections" className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
        {tabs.map((tabOption) => (
          <button key={tabOption.key} role="tab" aria-selected={tab === tabOption.key} onClick={() => setTab(tabOption.key)} className={clsx('min-h-10 shrink-0 rounded-lg px-4 text-sm font-medium', tab === tabOption.key ? 'bg-brand-700 text-white' : 'text-ink hover:bg-canvas')}>
            {tabOption.label}
          </button>
        ))}
      </div>
      {tab === 'conversations' && <Conversations persona={persona} />}
      {tab === 'meetings' && (persona.role === 'parent' ? <ParentMeetings persona={persona} /> : <StaffMeetings persona={persona} />)}
      {tab === 'overview' && leader && <ResponseOverview persona={persona} />}
      <p className="mt-3 flex items-start gap-2 text-xs text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        Conversations involve adults only: a parent or guardian and the school. Students do not take part. For anything urgent, please call the school.
      </p>
    </>
  );
}

// Conversations ------------------------------------------------------------------------------------------

function Conversations({ persona }: { persona: Persona }) {
  const inbox = useInbox(persona);
  const students = useStudents({ includeLeft: true });
  const lookups = useLookups();
  const [selected, setSelected] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const byId = useMemo(() => new Map((students.data ?? []).map((student) => [student.id, student])), [students.data]);
  const conversations = inbox.data ?? [];
  const current = conversations.find((conversation) => conversation.id === selected) ?? null;
  const isParent = persona.role === 'parent';

  useEffect(() => {
    // Desktop opens the most recent conversation; on phones the list shows first.
    if (!selected && conversations[0] && window.matchMedia('(min-width: 1024px)').matches) setSelected(conversations[0].id);
  }, [selected, conversations]);

  if (inbox.isLoading || students.isLoading) return <Loading />;

  return (
    <>
      {isParent && <div className="mb-4 flex justify-end"><Button onClick={() => setComposing(true)}><PenSquare className="size-4" aria-hidden /> New message</Button></div>}
      <ErrorNote error={inbox.error} />
      <Card className="grid min-h-128 overflow-hidden lg:grid-cols-[20rem_1fr]">
        <ul className={clsx('divide-y divide-line border-line lg:border-r', current && 'hidden lg:block')}>
          {conversations.length === 0 && <EmptyState title="No messages yet" />}
          {conversations.map((conversation) => {
            const last = conversation.messages.at(-1)!;
            const student = byId.get(conversation.studentId);
            const unread = conversation.messages.some((message) => message.authorType !== (isParent ? 'guardian' : 'staff') && !message.readAt);
            return (
              <li key={conversation.id}>
                <button onClick={() => setSelected(conversation.id)} className={clsx('block w-full px-4 py-3 text-left hover:bg-canvas', conversation.id === selected && 'bg-brand-50')}>
                  <span className="flex items-center justify-between gap-2">
                    <span className={clsx('truncate', unread ? 'font-semibold' : 'font-medium')}>{unread && <span className="mr-1.5 inline-block size-2 rounded-full bg-brand-600 align-middle" aria-label="Unread" />}{conversation.subject}</span>
                    <span className="shrink-0 text-xs text-muted">{formatDate(last.sentAt, { day: 'numeric', month: 'short' })}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    About {student ? `${student.firstName} ${student.lastName}` : 'a pupil'} · {conversation.to.kind === 'office' ? 'School office' : lookups.staffName(conversation.to.staffId)}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    {!isParent && awaitingSchool(conversation) && <Badge tone="warn">Awaiting reply</Badge>}
                    {!isParent && conversation.to.kind === 'office' && !conversation.ownerId && conversation.status === 'open' && <Badge tone="info">Not yet taken</Badge>}
                    {conversation.escalation && conversation.status === 'open' && <Badge tone="brand">Escalated</Badge>}
                    {conversation.status === 'resolved' && <Badge tone="ok">Resolved</Badge>}
                    {conversation.reported && <Badge tone="bad">Reported</Badge>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className={clsx(!current && 'hidden lg:block')}>
          {current ? <Thread key={current.id} conversation={current} student={byId.get(current.studentId)} onBack={() => setSelected(null)} /> : <EmptyState title="Choose a conversation" />}
        </div>
      </Card>
      {composing && <NewMessage persona={persona} onClose={() => setComposing(false)} onStarted={(id) => { setComposing(false); setSelected(id); }} />}
    </>
  );
}

function Thread({ conversation, student, onBack }: { conversation: Conversation; student?: Student; onBack: () => void }) {
  const persona = usePersona();
  const lookups = useLookups();
  const guardian = useGuardian(conversation.guardianId);
  const send = useSendMessage();
  const report = useReportConversation();
  const markRead = useMarkRead();
  const resolve = useResolveConversation();
  const [draft, setDraft] = useState('');
  const [escalating, setEscalating] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const isParent = persona.role === 'parent';
  const me = isParent ? { type: 'guardian' as const, id: persona.guardianId! } : { type: 'staff' as const, id: persona.staffId ?? persona.id };
  const authorName = (message: Conversation['messages'][number]) => (message.authorType === 'guardian' ? guardian.data?.fullName ?? 'Parent' : lookups.staffName(message.authorId));
  const isMine = (message: Conversation['messages'][number]) => message.authorType === me.type && message.authorId === me.id;
  const hasUnread = conversation.messages.some((message) => message.authorType !== me.type && !message.readAt);
  const hours = lookups.school!.communicationHours;
  const now = new Date().toISOString();
  const opens = isParent && !withinHours(hours, now) ? nextOpening(hours, now) : null;
  const owner = conversation.ownerId ?? (conversation.to.kind === 'staff' ? conversation.to.staffId : null);
  const headOfCampus = !isParent && persona.role === 'principal';

  useEffect(() => {
    if (hasUnread && !markRead.isPending) markRead.mutate({ conversationId: conversation.id, reader: { type: me.type } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.id, hasUnread]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-start gap-3 border-b border-line px-5 py-4">
        <button onClick={onBack} className="rounded-lg p-1.5 text-muted hover:bg-canvas lg:hidden" aria-label="Back to messages"><ArrowLeft className="size-5" /></button>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{conversation.subject}</h2>
          <p className="text-sm text-muted">
            About {student ? `${student.firstName} ${student.lastName} (${lookups.className(student.classGroupId)})` : 'a pupil'} · {guardian.data?.fullName ?? 'Parent'} and {conversation.to.kind === 'office' ? 'the school office' : lookups.staffName(conversation.to.staffId)}
          </p>
          {!isParent && (
            <p className="mt-1 text-xs text-muted">
              {owner ? <>Replying: <span className="font-medium text-ink">{lookups.staffName(owner)}</span></> : 'Nobody has taken this message yet'}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {!isParent && conversation.status === 'open' && !conversation.reported && <Button variant="secondary" busy={resolve.isPending} onClick={() => resolve.mutate(conversation.id)}><Check className="size-4" aria-hidden /> Mark resolved</Button>}
          {!isParent && conversation.to.kind === 'office' && can(persona, 'messages.office') && <Button variant="secondary" onClick={() => setAssigning(true)}>{conversation.ownerId ? 'Reassign' : 'Assign'}</Button>}
          {!conversation.escalation && !headOfCampus && persona.role !== 'proprietor' && (
            <Button variant="ghost" onClick={() => setEscalating(true)} title="Ask the head of the campus to step in"><ArrowUpCircle className="size-4" aria-hidden /> Escalate</Button>
          )}
          {conversation.reported ? (
            <Badge tone="bad">Reported to leadership</Badge>
          ) : (
            <Button variant="ghost" busy={report.isPending} onClick={() => report.mutate(conversation.id)} title="Report a safeguarding concern about this conversation"><Flag className="size-4" aria-hidden /> Report</Button>
          )}
        </div>
      </div>
      {conversation.escalation && (
        <p className="border-b border-line bg-brand-50 px-5 py-2.5 text-sm">
          <span className="font-medium">Escalated to {lookups.staffName(conversation.escalation.toStaffId)}</span> by {conversation.escalation.byType === 'guardian' ? 'the parent' : lookups.staffName(conversation.escalation.byId)} on {formatDate(conversation.escalation.at, { day: 'numeric', month: 'short' })}: “{conversation.escalation.reason}”
        </p>
      )}
      <ol className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {conversation.messages.map((message) => (
          <li key={message.id} className={clsx('flex gap-3', isMine(message) && 'flex-row-reverse')}>
            <Avatar name={authorName(message)} size="sm" />
            <div className={clsx('max-w-[75%] rounded-2xl px-4 py-2.5 text-sm', isMine(message) ? 'bg-brand-700 text-white' : 'bg-canvas')}>
              <p className="whitespace-pre-line">{message.body}</p>
              <p className={clsx('mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px]', isMine(message) ? 'text-brand-100' : 'text-muted')}>
                <span>{authorName(message)} · {formatDate(message.sentAt, { day: 'numeric', month: 'short' })} {formatTime(message.sentAt)}</span>
                {message.outsideHours && <span className="inline-flex items-center gap-0.5"><Clock className="size-3" aria-hidden /> outside hours</span>}
                {isMine(message) && (message.readAt ? <span className="inline-flex items-center gap-0.5"><CheckCheck className="size-3.5" aria-hidden /> Read {formatTime(message.readAt)}</span> : <span className="inline-flex items-center gap-0.5"><Check className="size-3.5" aria-hidden /> Sent</span>)}
              </p>
            </div>
          </li>
        ))}
      </ol>
      {conversation.status === 'resolved' && <p className="border-t border-line px-5 py-2 text-xs text-muted">Marked resolved. {isParent ? 'Reply if you need anything else and it will reopen.' : 'A new message from the parent reopens it.'}</p>}
      {opens && (
        <p className="flex items-start gap-2 border-t border-line bg-amber-50 px-5 py-2.5 text-xs text-amber-900">
          <Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          It is outside school communication hours. You can still send your message; staff will see it from {opens.time} on {opens.weekday}{opens.date !== DEMO_TODAY ? ` ${formatDate(opens.date, { day: 'numeric', month: 'short' })}` : ''}.
        </p>
      )}
      <form
        className="flex gap-2 border-t border-line p-4"
        onSubmit={(event) => {
          event.preventDefault();
          send.mutate({ conversationId: conversation.id, author: me, body: draft }, { onSuccess: () => setDraft('') });
        }}
      >
        <label className="sr-only" htmlFor="reply">Reply</label>
        <Textarea id="reply" rows={2} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a reply…" className="flex-1" />
        <Button type="submit" disabled={!draft.trim()} busy={send.isPending} className="self-end">Send</Button>
      </form>
      <ErrorNote error={send.error ?? report.error ?? resolve.error} />
      {escalating && <EscalateModal conversation={conversation} me={me} onClose={() => setEscalating(false)} />}
      {assigning && student && <AssignModal conversation={conversation} campusId={student.campusId} onClose={() => setAssigning(false)} />}
    </div>
  );
}

function EscalateModal({ conversation, me, onClose }: { conversation: Conversation; me: { type: 'guardian' | 'staff'; id: string }; onClose: () => void }) {
  const escalate = useEscalateConversation();
  const [reason, setReason] = useState('');
  return (
    <Modal
      open
      title="Escalate to the head of campus"
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={escalate.isPending} onClick={() => escalate.mutate({ conversationId: conversation.id, by: me, reason }, { onSuccess: onClose })}>Escalate</Button></>}
    >
      <p className="text-sm text-muted">The head teacher or principal of the child’s campus joins this conversation and can read all of it. {me.type === 'guardian' ? 'The teacher stays in the conversation.' : 'You stay in the conversation.'}</p>
      <Field label="Why are you escalating?">{(id) => <Textarea id={id} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />}</Field>
      <ErrorNote error={escalate.error} />
    </Modal>
  );
}

function AssignModal({ conversation, campusId, onClose }: { conversation: Conversation; campusId: string; onClose: () => void }) {
  const staff = useStaff();
  const assign = useAssignConversation();
  const options = (staff.data ?? []).filter((staffMember) => staffMember.employmentStatus === 'active' && staffMember.hasLogin && (staffMember.campusId === campusId || staffMember.role === 'Proprietor'));
  const [staffId, setStaffId] = useState(conversation.ownerId ?? options[0]?.id ?? '');
  return (
    <Modal open title="Who replies to this message?" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!staffId} busy={assign.isPending} onClick={() => assign.mutate({ conversationId: conversation.id, staffId }, { onSuccess: onClose })}>Assign</Button></>}>
      <Field label="Staff member" hint="They see the conversation in their messages and are expected to reply.">{(id) => <Select id={id} value={staffId} onValueChange={setStaffId} options={options.map((option) => ({ value: option.id, label: `${option.fullName} · ${option.title}` }))} />}</Field>
      <ErrorNote error={assign.error} />
    </Modal>
  );
}

function NewMessage({ persona, onClose, onStarted }: { persona: Persona; onClose: () => void; onStarted: (id: string) => void }) {
  const guardian = useGuardian(persona.guardianId ?? '');
  const students = useStudents({});
  const start = useStartConversation();
  const children = (students.data ?? []).filter((student) => guardian.data?.studentIds.includes(student.id));
  const [studentId, setStudentId] = useState('');
  const child = children.find((candidate) => candidate.id === studentId) ?? children[0];
  const contacts = useMessageableStaff(child?.id ?? '');
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const options = [...(contacts.data ?? []).map((contact) => ({ value: contact.staffId, label: contact.label })), { value: 'office', label: 'School office' }];
  const target = options.some((option) => option.value === to) ? to : options[0]!.value;

  return (
    <Modal
      open
      title="New message"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!child || subject.trim().length < 3 || !body.trim()}
            busy={start.isPending}
            onClick={() =>
              start.mutate(
                { studentId: child!.id, guardianId: persona.guardianId!, to: target === 'office' ? { kind: 'office' } : { kind: 'staff', staffId: target }, subject, body },
                { onSuccess: (conversation) => onStarted(conversation.id) },
              )
            }
          >
            Send
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="About">{(id) => <Select id={id} value={child?.id ?? ''} onValueChange={(value) => { setStudentId(value); setTo(''); }} options={children.map((childOption) => ({ value: childOption.id, label: `${childOption.firstName} ${childOption.lastName}` }))} />}</Field>
        <Field label="To" hint="Any of your child’s teachers, or the office">{(id) => <Select id={id} value={target} onValueChange={setTo} options={options} />}</Field>
      </div>
      <Field label="Subject">{(id) => <Input id={id} value={subject} onChange={(event) => setSubject(event.target.value)} />}</Field>
      <Field label="Message">{(id) => <Textarea id={id} rows={4} value={body} onChange={(event) => setBody(event.target.value)} />}</Field>
      <ErrorNote error={start.error} />
    </Modal>
  );
}

// Meetings ----------------------------------------------------------------------------------------------

const MEETING_TONE: Record<MeetingRequest['status'], Tone> = { requested: 'warn', confirmed: 'ok', declined: 'bad', cancelled: 'neutral' };
const MEETING_LABEL: Record<MeetingRequest['status'], string> = { requested: 'Waiting for the teacher', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled' };
const slotLabel = (slot: { date: string; time: string }) => `${formatDate(slot.date, { weekday: 'short', day: 'numeric', month: 'short' })}, ${slot.time}`;
const modeLabel = (mode: MeetingRequest['mode']) => (mode === 'phone' ? 'Phone call' : 'In person at school');

function MeetingCard({ meetingRequest, studentName, other, actions, forStaff = false }: { meetingRequest: MeetingRequest; studentName: string; other: string; actions?: ReactNode; forStaff?: boolean }) {
  return (
    <li className="space-y-2 px-5 py-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">About {studentName} · with {other}</p>
          <p className="text-muted">{modeLabel(meetingRequest.mode)} · requested {formatDate(meetingRequest.createdAt, { day: 'numeric', month: 'short' })}</p>
        </div>
        <Badge tone={MEETING_TONE[meetingRequest.status]}>{meetingRequest.status === 'confirmed' && meetingRequest.confirmedSlot ? `Confirmed · ${slotLabel(meetingRequest.confirmedSlot)}` : forStaff && meetingRequest.status === 'requested' ? 'Needs your answer' : MEETING_LABEL[meetingRequest.status]}</Badge>
      </div>
      <p>{meetingRequest.reason}</p>
      {meetingRequest.status === 'requested' && <p className="text-muted">Times offered: {meetingRequest.slots.map(slotLabel).join(' · ')}</p>}
      {meetingRequest.responseNote && <p className="rounded-lg bg-canvas px-3 py-2">“{meetingRequest.responseNote}”</p>}
      {actions}
    </li>
  );
}

function ParentMeetings({ persona }: { persona: Persona }) {
  const meetings = useMeetings({ guardianId: persona.guardianId });
  const students = useStudents({});
  const cancel = useCancelMeeting();
  const lookups = useLookups();
  const [requesting, setRequesting] = useState(false);
  if (meetings.isLoading || students.isLoading) return <Loading />;
  const name = (id: string) => { const student = students.data!.find((candidate) => candidate.id === id); return student ? student.firstName : 'your child'; };
  return (
    <>
      <div className="mb-4 flex justify-end"><Button onClick={() => setRequesting(true)}><CalendarClock className="size-4" aria-hidden /> Request a meeting</Button></div>
      <Card>
        <CardHeader title="Your meeting requests" subtitle="Offer a few times; the teacher confirms one" />
        {meetings.data!.length === 0 ? <EmptyState title="No meeting requests yet" /> : (
          <ul className="divide-y divide-line">
            {meetings.data!.map((meeting) => (
              <MeetingCard
                key={meeting.id}
                meetingRequest={meeting}
                studentName={name(meeting.studentId)}
                other={lookups.staffName(meeting.staffId)}
                actions={(meeting.status === 'requested' || meeting.status === 'confirmed') && meeting.slots.some((slot) => slot.date > DEMO_TODAY) && <Button variant="ghost" busy={cancel.isPending} onClick={() => cancel.mutate({ id: meeting.id, guardianId: persona.guardianId! })}>Cancel request</Button>}
              />
            ))}
          </ul>
        )}
        <ErrorNote error={cancel.error} />
      </Card>
      {requesting && <RequestMeetingModal persona={persona} onClose={() => setRequesting(false)} />}
    </>
  );
}

function timeOptions(communicationHours: CommunicationHours): string[] {
  const out: string[] = [];
  const [startHour, startMinute] = communicationHours.startsAt.split(':').map(Number) as [number, number];
  const [endHour, endMinute] = communicationHours.endsAt.split(':').map(Number) as [number, number];
  for (let minutes = startHour * 60 + startMinute; minutes < endHour * 60 + endMinute; minutes += 30) out.push(`${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`);
  return out;
}

function RequestMeetingModal({ persona, onClose }: { persona: Persona; onClose: () => void }) {
  const lookups = useLookups();
  const guardian = useGuardian(persona.guardianId ?? '');
  const students = useStudents({});
  const request = useRequestMeeting();
  const children = (students.data ?? []).filter((student) => guardian.data?.studentIds.includes(student.id));
  const [studentId, setStudentId] = useState('');
  const child = children.find((candidate) => candidate.id === studentId) ?? children[0];
  const contacts = useMessageableStaff(child?.id ?? '');
  const [staffId, setStaffId] = useState('');
  const teacher = contacts.data?.some((contact) => contact.staffId === staffId) ? staffId : contacts.data?.[0]?.staffId ?? '';
  const [mode, setMode] = useState<MeetingRequest['mode']>('in_person');
  const [reason, setReason] = useState('');
  const session = lookups.school!.session;
  const hours = lookups.school!.communicationHours;
  const times = timeOptions(hours);
  const first = nextSchoolDays(DEMO_TODAY, 1)[0]!;
  const [slots, setSlots] = useState([{ date: first, time: times.find((time) => time >= '15:00') ?? times[0]! }]);
  const setSlot = (index: number, patch: Partial<{ date: string; time: string }>) => setSlots((previous) => previous.map((existingSlot, slotIndex) => (slotIndex === index ? { ...existingSlot, ...patch } : existingSlot)));

  return (
    <Modal
      open
      size="lg"
      title="Request a meeting"
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!child || !teacher} busy={request.isPending} onClick={() => request.mutate({ studentId: child!.id, guardianId: persona.guardianId!, staffId: teacher, mode, reason, slots }, { onSuccess: onClose })}>Send request</Button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="About">{(id) => <Select id={id} value={child?.id ?? ''} onValueChange={(value) => { setStudentId(value); setStaffId(''); }} options={children.map((childOption) => ({ value: childOption.id, label: `${childOption.firstName} ${childOption.lastName}` }))} />}</Field>
        <Field label="With">{(id) => <Select id={id} value={teacher} onValueChange={setStaffId} options={(contacts.data ?? []).map((contact) => ({ value: contact.staffId, label: contact.label }))} />}</Field>
        <Field label="How">{(id) => <Select id={id} value={mode} onValueChange={(value) => setMode(value as MeetingRequest['mode'])} options={[{ value: 'in_person', label: 'In person at school' }, { value: 'phone', label: 'Phone call' }]} />}</Field>
      </div>
      <Field label="What would you like to discuss?">{(id) => <Textarea id={id} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />}</Field>
      <fieldset className="space-y-3">
        <legend className="mb-1 text-sm font-medium">Times that suit you (up to three)</legend>
        {slots.map((slot, index) => (
          <div key={index} className="flex flex-wrap items-end gap-2">
            <div className="min-w-[12rem] flex-1"><DatePicker label={`Option ${index + 1} date`} value={slot.date} onChange={(value) => setSlot(index, { date: value })} min={first} isDisabled={(isoDate) => !isSchoolDay(session, isoDate)} disabledHint="School days only" /></div>
            <div className="w-32 shrink-0"><Select label={`Option ${index + 1} time`} value={slot.time} onValueChange={(value) => setSlot(index, { time: value })} options={times.map((time) => ({ value: time, label: time }))} /></div>
            {slots.length > 1 && <Button variant="ghost" onClick={() => setSlots((previous) => previous.filter((_, slotIndex) => slotIndex !== index))}>Remove</Button>}
          </div>
        ))}
        {slots.length < 3 && <Button variant="secondary" onClick={() => setSlots((previous) => [...previous, { ...previous.at(-1)! }])}>Add another time</Button>}
      </fieldset>
      <ErrorNote error={request.error} />
    </Modal>
  );
}

function StaffMeetings({ persona }: { persona: Persona }) {
  const meetings = useMeetings({ staffId: persona.staffId });
  const students = useStudents({});
  const respond = useRespondMeeting();
  const [declining, setDeclining] = useState<string | null>(null);
  const [note, setNote] = useState('');
  if (meetings.isLoading || students.isLoading) return <Loading />;
  const name = (id: string) => { const student = students.data!.find((candidate) => candidate.id === id); return student ? `${student.firstName} ${student.lastName}` : 'a pupil'; };
  const pending = meetings.data!.filter((meeting) => meeting.status === 'requested');
  const rest = meetings.data!.filter((meeting) => meeting.status !== 'requested');
  const staffId = persona.staffId ?? '';
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Waiting for your answer" subtitle={`${pending.length} request${pending.length === 1 ? '' : 's'}`} />
        {pending.length === 0 ? <EmptyState title="Nothing waiting" /> : (
          <ul className="divide-y divide-line">
            {pending.map((meetingRequest) => (
              <MeetingCard
                key={meetingRequest.id}
                meetingRequest={meetingRequest}
                studentName={name(meetingRequest.studentId)}
                other="the parent"
                forStaff
                actions={
                  declining === meetingRequest.id ? (
                    <div className="space-y-2">
                      <Field label="Reason for the parent">{(id) => <Textarea id={id} rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. I am away on those days; could we talk by phone on Monday instead?" />}</Field>
                      <div className="flex gap-2">
                        <Button variant="danger" busy={respond.isPending} onClick={() => respond.mutate({ id: meetingRequest.id, staffId, answer: { decline: note } }, { onSuccess: () => { setDeclining(null); setNote(''); } })}>Decline request</Button>
                        <Button variant="ghost" onClick={() => setDeclining(null)}>Back</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {meetingRequest.slots.map((slot) => <Button key={`${slot.date}${slot.time}`} variant="secondary" busy={respond.isPending} onClick={() => respond.mutate({ id: meetingRequest.id, staffId, answer: { slot } })}>Confirm {slotLabel(slot)}</Button>)}
                      <Button variant="ghost" onClick={() => setDeclining(meetingRequest.id)}>Decline…</Button>
                    </div>
                  )
                }
              />
            ))}
          </ul>
        )}
        <ErrorNote error={respond.error} />
      </Card>
      <Card>
        <CardHeader title="Answered" />
        {rest.length === 0 ? <EmptyState title="No answered requests" /> : <ul className="divide-y divide-line">{rest.map((meetingRequest) => <MeetingCard key={meetingRequest.id} meetingRequest={meetingRequest} studentName={name(meetingRequest.studentId)} other="the parent" />)}</ul>}
      </Card>
    </div>
  );
}

// Response overview (leadership) -----------------------------------------------------------------------------

function ResponseOverview({ persona }: { persona: Persona }) {
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const report = useCommunicationReport(scope);
  const lookups = useLookups();
  const handlerName = (staffId: string) => (staffId === 'office' ? 'School office (not yet taken)' : lookups.staffName(staffId));
  const { sorted, header } = useSort(report.data?.awaitingByHandler ?? [], {
    handler: (handler) => handlerName(handler.staffId),
    count: (handler) => handler.count,
  }, { key: 'count', direction: 'desc' });
  if (report.isLoading || !lookups.ready) return <Loading />;
  const stats = report.data!;
  const minutes = stats.medianFirstResponseMinutes;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Waiting for a reply" value={stats.awaiting} hint={`${stats.waitingOverADay} for more than a day`} tone={stats.waitingOverADay ? 'warn' : undefined} />
        <Stat label="Office messages not yet taken" value={stats.unownedOffice} tone={stats.unownedOffice ? 'warn' : undefined} />
        <Stat label="Open escalations" value={stats.escalated} hint={`${stats.reported} reported`} />
        <Stat label="Typical first reply" value={minutes === null ? '—' : minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`} hint={`${stats.open} open · ${stats.resolved} resolved`} />
      </div>
      <Card>
        <CardHeader title="Waiting for a reply, by person" subtitle="Counts only: leadership reads a conversation only when it is addressed to the office, escalated or reported." />
        {stats.awaitingByHandler.length === 0 ? <EmptyState title="Every parent has had a reply" /> : (
          <Table>
            <thead><tr>
              <SortHeader {...header('handler')} hint="Open conversations where the parent wrote last, counted against whoever should answer: the staff member it was sent to (or who took it from the office) and anyone it was escalated to. Office messages nobody has taken yet count under School office.">Who should reply</SortHeader>
              <SortHeader {...header('count')} align="right">Conversations</SortHeader>
            </tr></thead>
            <tbody>
              {sorted.map((handler) => (
                <tr key={handler.staffId}><td>{handlerName(handler.staffId)}</td><td className="text-right tabular-nums">{handler.count}</td></tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

