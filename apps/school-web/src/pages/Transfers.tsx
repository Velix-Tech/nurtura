import { useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowRightLeft, Fingerprint, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Select, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import {
  useAcceptIncomingTransfer, useAddPasskey, useCancelTransfer, useNurturaSchools, usePasskeys, useRemovePasskey, useRequestTransfer, useRespondTransferConsent, useSendTransfer,
  useStudents, useTransferPackage, useTransfers,
} from '../data/queries';
import type { Persona, RecordTransfer } from '../data/types';
import { formatDate } from '../domain/dates';
import { usePersona, useSession } from '../session';

const STATUS: Record<RecordTransfer['status'], { label: string; tone: Tone }> = {
  awaiting_consent: { label: 'Waiting for parent', tone: 'warn' }, consented: { label: 'Parent agreed', tone: 'ok' }, refused: { label: 'Parent declined', tone: 'bad' },
  sent: { label: 'Sent', tone: 'neutral' }, cancelled: { label: 'Cancelled', tone: 'neutral' }, received: { label: 'Received: decide', tone: 'warn' }, accepted: { label: 'Accepted', tone: 'ok' }, declined: { label: 'Declined', tone: 'neutral' },
};
const INCLUDE_LABEL: Record<keyof RecordTransfer['include'], string> = { reportCards: 'Report cards', attendance: 'Attendance summary', development: 'Observations shared with parents', portfolio: 'Portfolio (only items the parent agreed to share)' };

export function TransfersPage() {
  const persona = usePersona();
  return persona.role === 'parent' ? <ParentTransfers persona={persona} /> : <StaffTransfers persona={persona} />;
}

function useName() {
  const students = useStudents({ includeLeft: true });
  return (id?: string) => { const student = students.data?.find((candidate) => candidate.id === id); return student ? `${student.firstName} ${student.lastName}` : 'Student'; };
}

function ParentTransfers({ persona }: { persona: Persona }) {
  const transfers = useTransfers({ guardianId: persona.guardianId });
  const respond = useRespondTransferConsent();
  const name = useName();
  if (transfers.isLoading) return <Loading />;
  return (
    <>
      <PageHeader title="Record transfers" subtitle="When your child moves to another school on Nurtura, their records go only with your agreement." />
      {transfers.data!.length === 0 ? <EmptyState title="No transfer requests" /> : (
        <div className="space-y-4">
          {transfers.data!.map((transfer) => (
            <Card key={transfer.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2"><p className="font-semibold">{name(transfer.studentId)} → {transfer.otherSchool.name}, {transfer.otherSchool.city}</p><Badge tone={STATUS[transfer.status].tone}>{STATUS[transfer.status].label}</Badge></div>
              <div className="text-sm"><p className="mb-1 text-muted">The school would send the basic profile and:</p><ul className="list-disc pl-5">{(Object.keys(transfer.include) as (keyof RecordTransfer['include'])[]).filter((recordKind) => transfer.include[recordKind]).map((recordKind) => <li key={recordKind}>{INCLUDE_LABEL[recordKind]}</li>)}</ul></div>
              {transfer.status === 'awaiting_consent' && (
                <div className="flex flex-wrap gap-2">
                  <Button busy={respond.isPending} onClick={() => respond.mutate({ id: transfer.id, guardianId: persona.guardianId!, grant: true })}>I agree to the transfer</Button>
                  <Button variant="secondary" busy={respond.isPending} onClick={() => respond.mutate({ id: transfer.id, guardianId: persona.guardianId!, grant: false })}>Do not send</Button>
                </div>
              )}
              <ErrorNote error={respond.error} />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function StaffTransfers({ persona }: { persona: Persona }) {
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const lookups = useLookups();
  const transfers = useTransfers({ campusId: scope });
  const name = useName();
  const send = useSendTransfer();
  const cancel = useCancelTransfer();
  const accept = useAcceptIncomingTransfer();
  const navigate = useNavigate();
  const { studentId: preset } = useSearch({ strict: false }) as { studentId?: string };
  const [starting, setStarting] = useState(!!preset);
  const [viewing, setViewing] = useState<string | null>(null);
  const by = persona.staffId ?? persona.id;
  if (transfers.isLoading || !lookups.ready) return <Loading />;
  const outgoing = transfers.data!.filter((transfer) => transfer.direction === 'outgoing');
  const incoming = transfers.data!.filter((transfer) => transfer.direction === 'incoming');
  return (
    <>
      <PageHeader title="Record transfers" subtitle="Move a student’s records to or from another Nurtura school. Parents agree first; portfolio items go only if the parent agreed to share each one." actions={<Button onClick={() => setStarting(true)}><ArrowRightLeft className="size-4" aria-hidden /> Transfer a student</Button>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Incoming" subtitle="From other Nurtura schools" />
          {incoming.length === 0 ? <EmptyState title="None" /> : (
            <ul className="divide-y divide-line">
              {incoming.map((transfer) => (
                <li key={transfer.id} className="space-y-2 px-5 py-4 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2"><p className="font-medium">{transfer.received!.child.firstName} {transfer.received!.child.lastName} · {transfer.received!.levelSought}</p><Badge tone={STATUS[transfer.status].tone}>{STATUS[transfer.status].label}</Badge></div>
                  <p className="text-muted">From {transfer.otherSchool.name}, {transfer.otherSchool.city} · parent {transfer.received!.guardian.fullName} · {formatDate(transfer.createdAt)}</p>
                  <ul className="list-disc pl-5 text-muted">{transfer.received!.summary.map((summaryLine) => <li key={summaryLine}>{summaryLine}</li>)}</ul>
                  {transfer.status === 'received' && <Button busy={accept.isPending} onClick={() => accept.mutate({ id: transfer.id, campusId: scope ?? 'cmp-lekki', actorId: by }, { onSuccess: () => navigate({ to: '/admissions' }) })}>Accept: add to admissions to enrol</Button>}
                </li>
              ))}
            </ul>
          )}
          <ErrorNote error={accept.error} />
        </Card>
        <Card>
          <CardHeader title="Outgoing" />
          {outgoing.length === 0 ? <EmptyState title="None" /> : (
            <ul className="divide-y divide-line">
              {outgoing.map((transfer) => (
                <li key={transfer.id} className="space-y-2 px-5 py-4 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2"><p className="font-medium">{name(transfer.studentId)} → {transfer.otherSchool.name}</p><Badge tone={STATUS[transfer.status].tone}>{STATUS[transfer.status].label}</Badge></div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="ghost" onClick={() => setViewing(transfer.id)}>What will be sent</Button>
                    {transfer.status === 'consented' && <Button busy={send.isPending} onClick={() => send.mutate({ id: transfer.id, actorId: by })}>Send records</Button>}
                    {(transfer.status === 'awaiting_consent' || transfer.status === 'consented') && <Button variant="ghost" busy={cancel.isPending} onClick={() => cancel.mutate(transfer.id)}>Cancel</Button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <ErrorNote error={send.error ?? cancel.error} />
        </Card>
      </div>
      {starting && <StartTransfer persona={persona} scope={scope} preset={preset} onClose={() => { setStarting(false); if (preset) void navigate({ to: '/transfers', search: {} }); }} />}
      {viewing && <PackageModal id={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

function PackageModal({ id, onClose }: { id: string; onClose: () => void }) {
  const transferPackage = useTransferPackage(id);
  return (
    <Modal open title="What will be sent" onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      {transferPackage.isLoading ? <Loading variant="inline" /> : <ul className="list-disc space-y-1 pl-5 text-sm">{transferPackage.data!.map((packageLine) => <li key={packageLine}>{packageLine}</li>)}</ul>}
      <p className="text-xs text-muted">Fees, staff notes and anything marked staff-only never leave the school.</p>
    </Modal>
  );
}

function StartTransfer({ persona, scope, preset, onClose }: { persona: Persona; scope: string | null; preset?: string; onClose: () => void }) {
  const lookups = useLookups();
  const students = useStudents({ campusId: scope });
  const [studentId, setStudentId] = useState(preset ?? '');
  const [query, setQuery] = useState('');
  const schools = useNurturaSchools(query);
  const [code, setCode] = useState('');
  const [include, setInclude] = useState<RecordTransfer['include']>({ reportCards: true, attendance: true, development: false, portfolio: true });
  const request = useRequestTransfer();
  const selectedStudent = students.data?.find((student) => student.id === studentId) ?? students.data?.[0];
  return (
    <Modal open size="lg" title="Transfer a student’s records" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!selectedStudent || !code} busy={request.isPending} onClick={() => request.mutate({ studentId: selectedStudent!.id, schoolCode: code, include, actorId: persona.staffId ?? persona.id }, { onSuccess: onClose })}>Ask the parent to agree</Button></>}>
      <Field label="Student">{(id) => <Select id={id} value={selectedStudent?.id ?? ''} onValueChange={setStudentId} options={(students.data ?? []).map((student) => ({ value: student.id, label: `${student.firstName} ${student.lastName} · ${lookups.className(student.classGroupId).split(' – ')[0]}` }))} />}</Field>
      <Field label="Receiving school" hint="Search the Nurtura directory by name or code, e.g. Greenfield or GFA">{(id) => <Input id={id} value={query} onChange={(event) => { setQuery(event.target.value); setCode(''); }} />}</Field>
      {(schools.data ?? []).length > 0 && (
        <div role="radiogroup" aria-label="Schools found" className="space-y-1">
          {schools.data!.map((school) => <button key={school.code} role="radio" aria-checked={code === school.code} onClick={() => setCode(school.code)} className={`block w-full rounded-lg border px-3 py-2 text-left text-sm ${code === school.code ? 'border-brand-700 bg-brand-50' : 'border-line hover:bg-canvas'}`}>{school.name} · {school.city} <span className="font-mono text-xs text-muted">{school.code}</span></button>)}
        </div>
      )}
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Send, besides the basic profile</legend>
        {(Object.keys(include) as (keyof RecordTransfer['include'])[]).map((recordKind) => (
          <label key={recordKind} className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={include[recordKind]} onChange={(event) => setInclude((previous) => ({ ...previous, [recordKind]: event.target.checked }))} />{INCLUDE_LABEL[recordKind]}</label>
        ))}
      </fieldset>
      <ErrorNote error={request.error} />
    </Modal>
  );
}

// My account: passkeys (M16) -------------------------------------------------------------------------------------

export function AccountPage() {
  const persona = usePersona();
  const staffId = persona.staffId ?? '';
  const keys = usePasskeys(staffId);
  const add = useAddPasskey();
  const remove = useRemovePasskey();
  const [label, setLabel] = useState('');
  if (!staffId) return <EmptyState title="Account settings are for staff accounts" />;
  if (keys.isLoading) return <Loading />;
  return (
    <>
      <PageHeader title="My account" subtitle={`${persona.fullName} · ${persona.title}`} />
      <Card className="max-w-2xl">
        <CardHeader title="Passkeys" subtitle="Sign in with your face, fingerprint or screen lock instead of a password. Nothing biometric leaves your device." />
        <ul className="divide-y divide-line">
          {keys.data!.length === 0 && <li className="px-5 py-4 text-sm text-muted">No passkeys yet. You sign in with your password.</li>}
          {keys.data!.map((key) => (
            <li key={key.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
              <span className="flex items-center gap-3"><KeyRound className="size-4 text-brand-700" aria-hidden /><span><span className="font-medium">{key.label}</span><span className="block text-muted">Added {formatDate(key.createdAt)}{key.lastUsedAt ? ` · last used ${formatDate(key.lastUsedAt)}` : ''}</span></span></span>
              <Button variant="ghost" busy={remove.isPending} onClick={() => remove.mutate({ id: key.id, staffId })}>Remove</Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-end gap-2 border-t border-line p-5">
          <div className="min-w-[14rem] flex-1"><Field label="Device name">{(id) => <Input id={id} value={label} placeholder="e.g. Work laptop" onChange={(event) => setLabel(event.target.value)} />}</Field></div>
          <Button busy={add.isPending} onClick={() => add.mutate({ staffId, label }, { onSuccess: () => setLabel('') })}><Fingerprint className="size-4" aria-hidden /> Add a passkey</Button>
        </div>
        <p className="px-5 pb-4 text-xs text-muted">Demo: adding a passkey is simulated and does not use your device. Your password keeps working as a fallback.</p>
        <ErrorNote error={add.error ?? remove.error} />
      </Card>
    </>
  );
}
