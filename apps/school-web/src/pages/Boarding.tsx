import clsx from 'clsx';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { DatePicker } from '../components/DatePicker';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Select, Stat, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import {
  useBoardersOf, useCancelExeat, useCheckInExeat, useCheckOutExeat, useDecideExeat, useExeats, useHouses, useMissingAlerts, useRequestExeat, useResolveAlert, useRolls, useStudents, useSubmitRoll,
} from '../data/queries';
import type { BoardingHouse, Exeat, Persona, RollStatus } from '../data/types';
import { defaultRoll, isOverdue } from '../domain/boarding';
import { addDays, DEMO_TODAY, formatDate, formatTime } from '../domain/dates';
import { usePersona, useSession } from '../session';

const EXEAT: Record<Exeat['status'], { label: string; tone: Tone }> = {
  requested: { label: 'Waiting for approval', tone: 'warn' }, approved: { label: 'Approved', tone: 'ok' }, declined: { label: 'Declined', tone: 'bad' },
  out: { label: 'Out of school', tone: 'info' }, returned: { label: 'Returned', tone: 'neutral' }, cancelled: { label: 'Cancelled', tone: 'neutral' },
};
const ROLL_LABEL: Record<RollStatus, string> = { present: 'Present', absent: 'Absent', sick_bay: 'Sick bay', on_exeat: 'On exeat' };
const range = (exeat: Exeat) => `${formatDate(exeat.leaveOn, { weekday: 'short', day: 'numeric', month: 'short' })} – ${formatDate(exeat.returnOn, { weekday: 'short', day: 'numeric', month: 'short' })}`;

export function BoardingPage() {
  const persona = usePersona();
  return persona.role === 'parent' ? <ParentBoarding persona={persona} /> : <StaffBoarding persona={persona} />;
}

function useNames() {
  const students = useStudents({});
  return { ready: !students.isLoading, name: (id: string) => { const student = students.data?.find((candidate) => candidate.id === id); return student ? `${student.firstName} ${student.lastName}` : 'Student'; }, students: students.data ?? [] };
}

// Staff -------------------------------------------------------------------------------------------------------------

function StaffBoarding({ persona }: { persona: Persona }) {
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const houses = useHouses(scope);
  const alerts = useMissingAlerts(scope);
  const exeats = useExeats({ campusId: scope });
  const [tab, setTab] = useState<'roll' | 'exeats' | 'alerts'>('roll');
  if (houses.isLoading || alerts.isLoading || exeats.isLoading) return <Loading />;
  if (houses.data!.length === 0) return <><PageHeader title="Boarding" /><EmptyState title="No boarding houses on this campus">Boarding at BrightPath is on the Ikeja campus. Choose Ikeja or all campuses.</EmptyState></>;
  const open = alerts.data!.filter((alert) => alert.status === 'open').length;
  const overdue = exeats.data!.filter((exeat) => isOverdue(exeat, DEMO_TODAY)).length;
  const boarders = houses.data!.reduce((total, house) => total + house.studentIds.length, 0);
  return (
    <>
      <PageHeader title="Boarding" subtitle="Roll calls, exeats and missing-student alerts. A boarder absent without an exeat raises an alert to the house parent, the principal and the parents at once." />
      {(open > 0 || overdue > 0) && (
        <p role="alert" className="mb-6 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {open > 0 && `${open} boarder${open > 1 ? 's' : ''} not accounted for. `}{overdue > 0 && `${overdue} exeat${overdue > 1 ? 's' : ''} overdue: the child has not checked back in.`}
          <button className="ml-auto font-medium underline" onClick={() => setTab('alerts')}>See alerts</button>
        </p>
      )}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Boarders" value={boarders} hint={houses.data!.map((house) => `${house.name.split(' ')[0]} ${house.studentIds.length}`).join(' · ')} />
        <Stat label="Out on exeat" value={exeats.data!.filter((exeat) => exeat.status === 'out').length} />
        <Stat label="Exeats to approve" value={exeats.data!.filter((exeat) => exeat.status === 'requested').length} tone={exeats.data!.some((exeat) => exeat.status === 'requested') ? 'warn' : undefined} />
        <Stat label="Open alerts" value={open + overdue} tone={open + overdue ? 'bad' : 'ok'} />
      </div>
      <div role="tablist" aria-label="Boarding sections" className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
        {([['roll', 'Roll call'], ['exeats', 'Exeats'], ['alerts', 'Alerts']] as const).map(([tabKey, tabLabel]) => (
          <button key={tabKey} role="tab" aria-selected={tab === tabKey} onClick={() => setTab(tabKey)} className={clsx('min-h-10 shrink-0 rounded-lg px-4 text-sm font-medium', tab === tabKey ? 'bg-brand-700 text-white' : 'hover:bg-canvas')}>{tabLabel}</button>
        ))}
      </div>
      {tab === 'roll' && <RollTab persona={persona} houses={houses.data!} exeats={exeats.data!} />}
      {tab === 'exeats' && <ExeatsTab persona={persona} exeats={exeats.data!} />}
      {tab === 'alerts' && <AlertsTab persona={persona} scope={scope} exeats={exeats.data!} />}
    </>
  );
}

function RollTab({ persona, houses, exeats }: { persona: Persona; houses: BoardingHouse[]; exeats: Exeat[] }) {
  const lookups = useLookups();
  const names = useNames();
  const [houseId, setHouseId] = useState(houses[0]!.id);
  const house = houses.find((candidate) => candidate.id === houseId)!;
  const rolls = useRolls(house.id);
  const submit = useSubmitRoll();
  const [slot, setSlot] = useState<'morning' | 'night'>('night');
  const [entries, setEntries] = useState(() => defaultRoll(house.studentIds, exeats, DEMO_TODAY));
  const [raised, setRaised] = useState<number | null>(null);
  const switchHouse = (id: string) => { setHouseId(id); setEntries(defaultRoll(houses.find((candidate) => candidate.id === id)!.studentIds, exeats, DEMO_TODAY)); setRaised(null); };
  if (rolls.isLoading || !names.ready || !lookups.ready) return <Loading />;
  const taken = rolls.data!.some((roll) => roll.date === DEMO_TODAY && roll.slot === slot);
  const absent = entries.filter((entry) => entry.status === 'absent').length;
  const set = (studentId: string, status: RollStatus) => setEntries((previous) => previous.map((rollEntry) => (rollEntry.studentId === studentId ? { ...rollEntry, status } : rollEntry)));
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="w-60"><Select label="House" value={house.id} onValueChange={switchHouse} options={houses.map((houseOption) => ({ value: houseOption.id, label: `${houseOption.name} (${houseOption.studentIds.length})` }))} /></div>
          <div className="w-40"><Select label="Roll" value={slot} onValueChange={(value) => setSlot(value as 'morning' | 'night')} options={[{ value: 'morning', label: 'Morning roll' }, { value: 'night', label: 'Night roll' }]} /></div>
          <p className="text-sm text-muted">House parent: {lookups.staffName(house.houseParentId)}</p>
        </div>
        {taken ? <EmptyState title={`Today’s ${slot} roll has been taken`} /> : (
          <>
            <ul className="divide-y divide-line">
              {entries.map((entry) => (
                <li key={entry.studentId} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-sm">
                  <span className="font-medium">{names.name(entry.studentId)}</span>
                  <span className="flex gap-1" role="radiogroup" aria-label={`${names.name(entry.studentId)}: roll status`}>
                    {(['present', 'absent', 'sick_bay', 'on_exeat'] as RollStatus[]).map((rollStatus) => {
                      const disabled = rollStatus === 'on_exeat' && entry.status !== 'on_exeat';
                      return (
                        <button key={rollStatus} role="radio" aria-checked={entry.status === rollStatus} disabled={disabled} onClick={() => set(entry.studentId, rollStatus)}
                          className={clsx('min-h-9 rounded-lg border px-2.5 text-xs', entry.status === rollStatus ? (rollStatus === 'absent' ? 'border-red-600 bg-red-600 text-white' : 'border-brand-700 bg-brand-700 text-white') : 'border-line bg-white hover:bg-canvas', disabled && 'cursor-not-allowed opacity-40')}>
                          {ROLL_LABEL[rollStatus]}
                        </button>
                      );
                    })}
                  </span>
                </li>
              ))}
            </ul>
            <div className="space-y-2 border-t border-line p-4">
              {absent > 0 && <p className="text-sm text-red-800">{absent} marked absent. Submitting raises a missing-student alert for each and notifies the house parent, the principal and the parents.</p>}
              <ErrorNote error={submit.error} />
              <Button busy={submit.isPending} onClick={() => submit.mutate({ houseId: house.id, date: DEMO_TODAY, slot, entries, takenBy: persona.staffId ?? persona.id }, { onSuccess: (alertsRaised) => setRaised(alertsRaised) })}>Submit {slot} roll</Button>
              {raised !== null && <p role="status" className="text-sm">{raised ? `${raised} alert${raised > 1 ? 's' : ''} raised.` : 'Roll saved. Every boarder accounted for.'}</p>}
            </div>
          </>
        )}
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader title="Recent roll calls" />
        {rolls.data!.length === 0 ? <EmptyState title="None yet" /> : (
          <ul className="divide-y divide-line">
            {rolls.data!.slice(0, 8).map((roll) => (
              <li key={roll.id} className="px-5 py-3 text-sm">
                <p className="font-medium">{formatDate(roll.date, { weekday: 'short', day: 'numeric', month: 'short' })} · {roll.slot} roll</p>
                <p className="text-muted">{roll.entries.filter((entry) => entry.status === 'present').length} present · {roll.entries.filter((entry) => entry.status === 'on_exeat').length} on exeat · {roll.entries.filter((entry) => entry.status === 'sick_bay').length} sick bay · {roll.entries.filter((entry) => entry.status === 'absent').length} absent · {lookups.staffName(roll.takenBy)} at {formatTime(roll.takenAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function ExeatsTab({ persona, exeats }: { persona: Persona; exeats: Exeat[] }) {
  const names = useNames();
  const lookups = useLookups();
  const decide = useDecideExeat();
  const out = useCheckOutExeat();
  const back = useCheckInExeat();
  const [declining, setDeclining] = useState<Exeat | null>(null);
  const [gate, setGate] = useState<Exeat | null>(null);
  const by = persona.staffId ?? persona.id;
  if (!names.ready) return <Loading />;
  const group = (title: string, list: Exeat[], actions?: (exeat: Exeat) => ReactNode) => (
    <Card>
      <CardHeader title={title} subtitle={`${list.length}`} />
      {list.length === 0 ? <EmptyState title="None" /> : (
        <ul className="divide-y divide-line">
          {list.map((exeat) => (
            <li key={exeat.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm">
              <div>
                <p className="font-medium">{names.name(exeat.studentId)} · {range(exeat)}</p>
                <p className="text-muted">{exeat.reason} · collected by {exeat.collector.fullName} ({exeat.collector.relationship}, {exeat.collector.phone})</p>
                {exeat.departedAt && <p className="text-xs text-muted">Left {formatDate(exeat.departedAt, { day: 'numeric', month: 'short' })} {formatTime(exeat.departedAt)}{exeat.departureCheckedBy ? `, checked by ${lookups.staffName(exeat.departureCheckedBy)}` : ''}{exeat.returnedAt ? ` · back ${formatDate(exeat.returnedAt, { day: 'numeric', month: 'short' })} ${formatTime(exeat.returnedAt)}` : ''}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isOverdue(exeat, DEMO_TODAY) ? <Badge tone="bad">Overdue</Badge> : <Badge tone={EXEAT[exeat.status].tone}>{EXEAT[exeat.status].label}</Badge>}
                {actions?.(exeat)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
  return (
    <div className="space-y-6">
      {group('Waiting for approval', exeats.filter((exeat) => exeat.status === 'requested'), (exeat) => (
        <>
          <Button variant="secondary" busy={decide.isPending} onClick={() => decide.mutate({ id: exeat.id, approve: true, note: '', by })}>Approve</Button>
          <Button variant="ghost" onClick={() => setDeclining(exeat)}>Decline…</Button>
        </>
      ))}
      {group('Approved: leaving soon', exeats.filter((exeat) => exeat.status === 'approved'), (exeat) => <Button variant="secondary" onClick={() => setGate(exeat)}>Check out at gate</Button>)}
      {group('Out of school', exeats.filter((exeat) => exeat.status === 'out'), (exeat) => <Button variant="secondary" busy={back.isPending} onClick={() => back.mutate(exeat.id)}>Checked back in</Button>)}
      {group('Earlier', exeats.filter((exeat) => ['returned', 'declined', 'cancelled'].includes(exeat.status)))}
      <ErrorNote error={decide.error ?? back.error} />
      {declining && <DeclineExeat exeat={declining} by={by} onClose={() => setDeclining(null)} />}
      {gate && (
        <Modal open title={`Gate check: ${names.name(gate.studentId)}`} onClose={() => setGate(null)} footer={<><Button variant="danger" busy={out.isPending} onClick={() => out.mutate({ id: gate.id, collectorMatches: false, by })}>Someone else is collecting</Button><Button busy={out.isPending} onClick={() => out.mutate({ id: gate.id, collectorMatches: true, by }, { onSuccess: () => setGate(null) })}>Identity matches: release</Button></>}>
          <p className="flex gap-2 text-sm"><ShieldCheck className="size-4 shrink-0 text-brand-700" aria-hidden />Release the child only to the named adult. Check their ID against the details the parent gave.</p>
          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-canvas p-3 text-sm">
            <div><dt className="text-muted">Collector</dt><dd className="font-medium">{gate.collector.fullName}</dd></div>
            <div><dt className="text-muted">Relationship</dt><dd className="font-medium">{gate.collector.relationship}</dd></div>
            <div><dt className="text-muted">Phone</dt><dd className="font-medium">{gate.collector.phone}</dd></div>
            <div><dt className="text-muted">Dates</dt><dd className="font-medium">{range(gate)}</dd></div>
          </dl>
          <ErrorNote error={out.error} />
        </Modal>
      )}
    </div>
  );
}

function DeclineExeat({ exeat, by, onClose }: { exeat: Exeat; by: string; onClose: () => void }) {
  const decide = useDecideExeat();
  const [note, setNote] = useState('');
  return (
    <Modal open title="Decline exeat" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" busy={decide.isPending} onClick={() => decide.mutate({ id: exeat.id, approve: false, note, by }, { onSuccess: onClose })}>Decline</Button></>}>
      <Field label="Reason for the parent">{(id) => <Textarea id={id} rows={3} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      <ErrorNote error={decide.error} />
    </Modal>
  );
}

function AlertsTab({ persona, scope, exeats }: { persona: Persona; scope: string | null; exeats: Exeat[] }) {
  const alerts = useMissingAlerts(scope);
  const names = useNames();
  const lookups = useLookups();
  const resolve = useResolveAlert();
  const back = useCheckInExeat();
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (alerts.isLoading || !names.ready) return <Loading />;
  const open = alerts.data!.filter((alert) => alert.status === 'open');
  const overdue = exeats.filter((exeat) => isOverdue(exeat, DEMO_TODAY));
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Not accounted for" subtitle="Absent at roll call without an exeat" />
        {open.length === 0 ? <EmptyState title="Every boarder is accounted for" /> : (
          <ul className="divide-y divide-line">
            {open.map((alert) => (
              <li key={alert.id} className="space-y-2 bg-red-50/50 px-5 py-3 text-sm">
                <p className="font-medium text-red-900">{names.name(alert.studentId)} · missing since {formatTime(alert.raisedAt)} {formatDate(alert.raisedAt, { day: 'numeric', month: 'short' })}</p>
                <p className="text-muted">Told: {alert.notified.map((notification) => notification.who).join(', ')}</p>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[16rem] flex-1"><Field label="Where was the child found, and by whom?">{(id) => <Input id={id} value={notes[alert.id] ?? ''} onChange={(event) => setNotes((previous) => ({ ...previous, [alert.id]: event.target.value }))} />}</Field></div>
                  <Button busy={resolve.isPending} onClick={() => resolve.mutate({ id: alert.id, note: notes[alert.id] ?? '', by: persona.staffId ?? persona.id })}>Mark found</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <ErrorNote error={resolve.error} />
      </Card>
      <Card>
        <CardHeader title="Overdue from exeat" subtitle="Past the return date and not checked back in. Call the collector and the parents." />
        {overdue.length === 0 ? <EmptyState title="No overdue exeats" /> : (
          <ul className="divide-y divide-line">
            {overdue.map((exeat) => (
              <li key={exeat.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <span><span className="font-medium">{names.name(exeat.studentId)}</span> <span className="text-muted">· due back {formatDate(exeat.returnOn, { weekday: 'short', day: 'numeric', month: 'short' })} · {exeat.collector.fullName}, {exeat.collector.phone}</span></span>
                <Button variant="secondary" busy={back.isPending} onClick={() => back.mutate(exeat.id)}>Checked back in</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Resolved" />
        <ul className="divide-y divide-line">
          {alerts.data!.filter((alert) => alert.status === 'found').map((alert) => (
            <li key={alert.id} className="px-5 py-3 text-sm"><span className="font-medium">{names.name(alert.studentId)}</span> <span className="text-muted">· {formatDate(alert.raisedAt, { day: 'numeric', month: 'short' })} · found by {lookups.staffName(alert.resolvedBy!)} after {Math.round((Date.parse(alert.resolvedAt!) - Date.parse(alert.raisedAt)) / 60000)} min: {alert.resolvedNote}</span></li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

// Parents ---------------------------------------------------------------------------------------------------------

function ParentBoarding({ persona }: { persona: Persona }) {
  const guardianId = persona.guardianId ?? '';
  const boarders = useBoardersOf(guardianId);
  const exeats = useExeats({ guardianId });
  const names = useNames();
  const cancel = useCancelExeat();
  const [requesting, setRequesting] = useState(false);
  if (boarders.isLoading || exeats.isLoading || !names.ready) return <Loading />;
  if (boarders.data!.length === 0) return <><PageHeader title="Boarding" /><EmptyState title="None of your children board">Boarding requests appear here if a child becomes a boarder.</EmptyState></>;
  return (
    <>
      <PageHeader title="Boarding" subtitle={boarders.data!.map((boarder) => `${names.name(boarder.studentId)} · ${boarder.house}`).join(' · ')} actions={<Button onClick={() => setRequesting(true)}>Request an exeat</Button>} />
      <Card>
        <CardHeader title="Exeat requests" subtitle="The school checks the collector’s identity at the gate." />
        {exeats.data!.length === 0 ? <EmptyState title="No requests yet" /> : (
          <ul className="divide-y divide-line">
            {exeats.data!.map((exeat) => (
              <li key={exeat.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm">
                <div>
                  <p className="font-medium">{names.name(exeat.studentId)} · {range(exeat)}</p>
                  <p className="text-muted">{exeat.reason} · collected by {exeat.collector.fullName}</p>
                  {exeat.decisionNote && <p className="text-muted">“{exeat.decisionNote}”</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={EXEAT[exeat.status].tone}>{EXEAT[exeat.status].label}</Badge>
                  {(exeat.status === 'requested' || exeat.status === 'approved') && <Button variant="ghost" busy={cancel.isPending} onClick={() => cancel.mutate({ id: exeat.id, guardianId })}>Cancel</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {requesting && <RequestExeat persona={persona} studentIds={boarders.data!.map((boarder) => boarder.studentId)} names={names.name} onClose={() => setRequesting(false)} />}
    </>
  );
}

function RequestExeat({ persona, studentIds, names, onClose }: { persona: Persona; studentIds: string[]; names: (id: string) => string; onClose: () => void }) {
  const request = useRequestExeat();
  const tomorrow = addDays(DEMO_TODAY, 1);
  const [form, setForm] = useState({ studentId: studentIds[0]!, reason: '', leaveOn: tomorrow, returnOn: addDays(tomorrow, 2), fullName: persona.fullName, relationship: 'Mother', phone: '' });
  return (
    <Modal
      open
      title="Request an exeat"
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={request.isPending} onClick={() => request.mutate({ studentId: form.studentId, guardianId: persona.guardianId!, reason: form.reason, leaveOn: form.leaveOn, returnOn: form.returnOn, collector: { fullName: form.fullName, relationship: form.relationship, phone: form.phone } }, { onSuccess: onClose })}>Send request</Button></>}
    >
      {studentIds.length > 1 && <Field label="Child">{(id) => <Select id={id} value={form.studentId} onValueChange={(value) => setForm((previous) => ({ ...previous, studentId: value }))} options={studentIds.map((studentId) => ({ value: studentId, label: names(studentId) }))} />}</Field>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Leaving on">{(id) => <DatePicker id={id} value={form.leaveOn} min={tomorrow} onChange={(value) => setForm((previous) => ({ ...previous, leaveOn: value, returnOn: value >= previous.returnOn ? addDays(value, 1) : previous.returnOn }))} />}</Field>
        <Field label="Returning on">{(id) => <DatePicker id={id} value={form.returnOn} min={addDays(form.leaveOn, 1)} onChange={(value) => setForm((previous) => ({ ...previous, returnOn: value }))} />}</Field>
      </div>
      <Field label="Reason">{(id) => <Input id={id} value={form.reason} onChange={(event) => setForm((previous) => ({ ...previous, reason: event.target.value }))} />}</Field>
      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">Who will collect?</legend>
        <Field label="Full name">{(id) => <Input id={id} value={form.fullName} onChange={(event) => setForm((previous) => ({ ...previous, fullName: event.target.value }))} />}</Field>
        <Field label="Relationship">{(id) => <Input id={id} value={form.relationship} onChange={(event) => setForm((previous) => ({ ...previous, relationship: event.target.value }))} />}</Field>
        <Field label="Phone">{(id) => <Input id={id} type="tel" value={form.phone} onChange={(event) => setForm((previous) => ({ ...previous, phone: event.target.value }))} />}</Field>
      </fieldset>
      <p className="text-xs text-muted">The collector must show ID at the gate. The school will not release your child to anyone else.</p>
      <ErrorNote error={request.error} />
    </Modal>
  );
}
