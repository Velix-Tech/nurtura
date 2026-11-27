import { KeyRound, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SortHeader, useSort } from '../components/sorting';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Loading, Modal, PageHeader, Select, Table } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useActivateAccounts, useEligibleStudents, useRevealActivation, useStudentAccounts, useStudents, useSuspendAccount, useVerifyDob } from '../data/queries';
import type { DeliveryMethod, Student, StudentAccount } from '../data/types';
import { can } from '../domain/access';
import { ageOn, DEMO_TODAY, formatDate, formatTime } from '../domain/dates';
import { usePersona, useSession } from '../session';

const DELIVERY: Record<DeliveryMethod, string> = {
  in_person: 'In the office (show once on screen)',
  guardian: 'Send to the parent to hand over',
  student_contact: "Send to the student's own email or phone",
};
const HINTS = {
  delivery: 'How the student’s one-time activation code reaches them: shown once on screen in the office, or sent to the parent or to the student. Sending is simulated in this demo.',
  expires: 'When this one-time activation code stops working. After that, issue a new code.',
};
/** The student's one live activation code, if any. */
const liveActivation = (account: StudentAccount) => account.activations.find((activation) => !activation.redeemedAt && !activation.revokedAt);
const DOB_METHODS = ['Birth certificate sighted', 'International passport sighted', 'NIN slip sighted', 'Admission records checked'];

export function StudentAccountsPage() {
  const persona = usePersona();
  const { campusId } = useSession();
  const lookups = useLookups();
  const scope = persona.campusId ?? campusId;
  const eligible = useEligibleStudents(scope);
  const accounts = useStudentAccounts();
  const students = useStudents({ campusId: scope });
  const activate = useActivateAccounts();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkMethod, setBulkMethod] = useState<DeliveryMethod>('in_person');
  const [verifying, setVerifying] = useState<Student | null>(null);
  const [revealing, setRevealing] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const byId = new Map((students.data ?? []).map((student) => [student.id, student]));
  const inScope = (accounts.data ?? []).filter((account) => byId.has(account.studentId));
  const pending = inScope.filter((account) => account.status === 'pending_activation');
  const active = inScope.filter((account) => account.status !== 'pending_activation');
  const fullName = (student?: Student) => (student ? `${student.firstName} ${student.lastName}` : undefined);
  const eligibleSort = useSort(eligible.data ?? [], {
    listed: (student) => eligible.data?.indexOf(student),
    student: (student) => fullName(student),
    class: (student) => lookups.className(student.classGroupId),
    age: (student) => ageOn(student.dateOfBirth, DEMO_TODAY),
    dateOfBirth: (student) => student.dateOfBirth,
  }, { key: 'listed', direction: 'asc' });
  const pendingSort = useSort(pending, {
    listed: (account) => pending.indexOf(account),
    student: (account) => fullName(byId.get(account.studentId)),
    delivery: (account) => { const activation = liveActivation(account); return activation && (activation.deliveryMethod !== 'in_person' ? 'Sent' : activation.revealedAt ? 'Shown once' : 'Ready to show'); },
    expires: (account) => liveActivation(account)?.expiresAt,
  }, { key: 'listed', direction: 'asc' });

  if (!can(persona, 'accounts.activate')) return <ErrorNote error={new Error('Only school management can activate student accounts.')} />;
  if (eligible.isLoading || accounts.isLoading || students.isLoading || !lookups.ready) return <Loading />;
  const actor = persona.staffId ?? persona.id;
  const run = (ids: string[], method: DeliveryMethod) =>
    activate.mutate(
      { studentIds: ids, deliveryMethod: method, actorId: actor },
      {
        onSuccess: (result) => {
          setSelected(new Set());
          setNotice(`${result.started.length} activation${result.started.length === 1 ? '' : 's'} started.${result.refused.length ? ` Not started for ${result.refused.join(', ')}: verify the date of birth first.` : ''}`);
        },
      },
    );

  return (
    <>
      <PageHeader title="Student accounts" subtitle="Students aged 18 and over can have their own account. No account exists for anyone under 18." />
      {notice && <p role="status" className="mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-ok">{notice}</p>}
      <ErrorNote error={activate.error} />

      <Card>
        <CardHeader
          title="Eligible students"
          subtitle="Actively enrolled, 18 or older, without an account"
          action={
            selected.size > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-72"><Select size="sm" label="Delivery for selected" value={bulkMethod} onValueChange={(value) => setBulkMethod(value as DeliveryMethod)} options={(Object.keys(DELIVERY) as DeliveryMethod[]).map((deliveryMethod) => ({ value: deliveryMethod, label: DELIVERY[deliveryMethod] }))} /></div>
                <Button busy={activate.isPending} onClick={() => run([...selected], bulkMethod)}>Activate {selected.size} selected</Button>
              </div>
            )
          }
        />
        {eligible.data!.length === 0 ? <EmptyState title="No eligible students">Students appear here once they turn 18.</EmptyState> : (
          <Table>
            <thead><tr><th className="w-10"><span className="sr-only">Select</span></th><SortHeader {...eligibleSort.header('student')}>Student</SortHeader><SortHeader {...eligibleSort.header('class')} className="hidden sm:table-cell">Class</SortHeader><SortHeader {...eligibleSort.header('age')}>Age</SortHeader><SortHeader {...eligibleSort.header('dateOfBirth')}>Date of birth</SortHeader><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {eligibleSort.sorted.map((student) => (
                <tr key={student.id}>
                  <td><input type="checkbox" aria-label={`Select ${student.firstName} ${student.lastName}`} checked={selected.has(student.id)} onChange={(event) => setSelected((set) => { const nextSelected = new Set(set); if (event.target.checked) nextSelected.add(student.id); else nextSelected.delete(student.id); return nextSelected; })} /></td>
                  <td className="font-medium">{student.firstName} {student.lastName}<span className="block font-mono text-xs text-muted">{student.nurturaId}</span></td>
                  <td className="hidden text-muted sm:table-cell">{lookups.className(student.classGroupId)}</td>
                  <td className="tabular-nums">{ageOn(student.dateOfBirth, DEMO_TODAY)}</td>
                  <td>
                    {formatDate(student.dateOfBirth)}
                    <span className="block">{student.dobVerified ? <Badge tone="ok"><ShieldCheck className="size-3" aria-hidden /> Verified</Badge> : <button className="text-xs font-semibold text-brand-700 hover:underline" onClick={() => setVerifying(student)}>Verify date of birth</button>}</span>
                  </td>
                  <td className="text-right"><Button variant="secondary" disabled={!student.dobVerified} busy={activate.isPending} onClick={() => run([student.id], 'in_person')}><KeyRound className="size-4" aria-hidden /> Activate</Button></td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader title="Waiting to be activated" subtitle="Each student has their own one-time code. Codes are never listed together." />
        {pending.length === 0 ? <EmptyState title="Nothing waiting" /> : (
          <Table>
            <thead><tr><SortHeader {...pendingSort.header('student')}>Student</SortHeader><SortHeader {...pendingSort.header('delivery')} hint={HINTS.delivery}>Delivery</SortHeader><SortHeader {...pendingSort.header('expires')} className="hidden md:table-cell" hint={HINTS.expires}>Expires</SortHeader><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {pendingSort.sorted.map((account) => {
                const student = byId.get(account.studentId)!;
                const act = liveActivation(account);
                return (
                  <tr key={account.studentId}>
                    <td className="font-medium">{student.firstName} {student.lastName}</td>
                    <td>{act ? (act.deliveryMethod === 'in_person' ? (act.revealedAt ? <Badge>Shown once at {formatTime(act.revealedAt)}</Badge> : <Badge tone="warn">Ready to show in the office</Badge>) : <Badge tone="info">Sent ({act.deliveryMethod === 'guardian' ? 'via parent' : 'to student'}), simulated</Badge>) : '—'}</td>
                    <td className="hidden text-muted md:table-cell">{act ? `${formatDate(act.expiresAt)} ${formatTime(act.expiresAt)}` : '—'}</td>
                    <td className="space-x-1 text-right whitespace-nowrap">
                      {act?.deliveryMethod === 'in_person' && !act.revealedAt && <Button onClick={() => setRevealing(account.studentId)}>Show details</Button>}
                      <Button variant="ghost" onClick={() => run([account.studentId], act?.deliveryMethod ?? 'in_person')}>New code</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader title="Active accounts" subtitle="Adult students see their own records and fees. Parents keep their access and notifications." />
        {active.length === 0 ? <EmptyState title="No active accounts yet" /> : <ActiveAccounts accounts={active} byId={byId} />}
      </Card>

      {verifying && <VerifyDobModal student={verifying} onClose={() => setVerifying(null)} />}
      {revealing && <RevealModal studentId={revealing} onClose={() => setRevealing(null)} />}
    </>
  );
}

function ActiveAccounts({ accounts, byId }: { accounts: StudentAccount[]; byId: Map<string, Student> }) {
  const lookups = useLookups();
  const suspend = useSuspendAccount();
  const { sorted, header } = useSort(accounts, {
    listed: (account) => accounts.indexOf(account),
    student: (account) => { const student = byId.get(account.studentId); return student && `${student.firstName} ${student.lastName}`; },
    class: (account) => { const student = byId.get(account.studentId); return student && lookups.className(student.classGroupId); },
    status: (account) => (account.status === 'active' ? 'Active' : 'Suspended'),
    activated: (account) => account.activatedAt,
  }, { key: 'listed', direction: 'asc' });
  return (
    <Table>
      <thead><tr><SortHeader {...header('student')}>Student</SortHeader><SortHeader {...header('class')} className="hidden sm:table-cell">Class</SortHeader><SortHeader {...header('status')}>Status</SortHeader><SortHeader {...header('activated')} className="hidden md:table-cell">Activated</SortHeader><th><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>
        {sorted.map((account) => {
          const student = byId.get(account.studentId)!;
          return (
            <tr key={account.studentId}>
              <td className="font-medium">{student.firstName} {student.lastName}<span className="block text-xs text-muted">{account.contact}</span></td>
              <td className="hidden text-muted sm:table-cell">{lookups.className(student.classGroupId)}</td>
              <td>{account.status === 'active' ? <Badge tone="ok">Active</Badge> : <Badge tone="bad">Suspended</Badge>}</td>
              <td className="hidden text-muted md:table-cell">{account.activatedAt ? formatDate(account.activatedAt) : '—'}</td>
              <td className="text-right">{account.status === 'active' && <Button variant="ghost" busy={suspend.isPending} onClick={() => suspend.mutate(account.studentId)}>Suspend</Button>}</td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

function VerifyDobModal({ student, onClose }: { student: Student; onClose: () => void }) {
  const persona = usePersona();
  const verify = useVerifyDob();
  const [method, setMethod] = useState(DOB_METHODS[0]!);
  return (
    <Modal open title={`Verify date of birth: ${student.firstName} ${student.lastName}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={verify.isPending} onClick={() => verify.mutate({ studentId: student.id, method, actorId: persona.staffId ?? persona.id }, { onSuccess: onClose })}>Record verification</Button></>}>
      <p className="text-sm">Recorded date of birth: <strong>{formatDate(student.dateOfBirth, { day: 'numeric', month: 'long', year: 'numeric' })}</strong> (age {ageOn(student.dateOfBirth, DEMO_TODAY)}).</p>
      <Field label="How was it verified?">{(id) => <Select id={id} value={method} onValueChange={setMethod} options={DOB_METHODS.map((verificationMethod) => ({ value: verificationMethod, label: verificationMethod }))} />}</Field>
      <p className="text-xs text-muted">Nurtura records who verified it and how. No copy of the document is stored.</p>
      <ErrorNote error={verify.error} />
    </Modal>
  );
}

function RevealModal({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const persona = usePersona();
  const reveal = useRevealActivation();
  const [secondsLeft, setSecondsLeft] = useState(600);
  const started = useRef(false);
  useEffect(() => {
    // Reveal exactly once, even when React re-runs effects in development.
    if (started.current) return;
    started.current = true;
    reveal.mutate({ studentId, actorId: persona.staffId ?? persona.id });
  }, [reveal, studentId, persona]);
  useEffect(() => {
    if (!reveal.data) return;
    const timer = setInterval(() => setSecondsLeft((previous) => Math.max(0, previous - 1)), 1000);
    return () => clearInterval(timer);
  }, [reveal.data]);
  useEffect(() => {
    if (secondsLeft === 0) onClose();
  }, [secondsLeft, onClose]);

  return (
    <Modal open size="lg" title="Activation details" onClose={onClose} footer={<Button onClick={onClose}>Done: hide these details</Button>}>
      {reveal.isPending && <Loading variant="inline" />}
      <ErrorNote error={reveal.error} />
      {reveal.data && (
        <div className="space-y-4">
          <p className="text-sm">Confirm you are speaking to <strong>{reveal.data.name}</strong> in person, then let them copy these details. They are shown <strong>once</strong>.</p>
          <div className="grid gap-3 rounded-xl bg-brand-800 p-6 text-white sm:grid-cols-2">
            <div><p className="text-xs text-brand-200">Login ID</p><p className="mt-1 font-mono text-2xl font-semibold tracking-wide">{reveal.data.loginId}</p></div>
            <div><p className="text-xs text-brand-200">One-time code</p><p className="mt-1 font-mono text-2xl font-semibold tracking-widest">{reveal.data.code}</p></div>
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Go to the Nurtura activation page (in this demo: <span className="font-mono text-ink">/activate</span>).</li>
            <li>Enter the login ID and code, then choose your own password and add your own email or phone.</li>
            <li>The code works once and expires {formatDate(reveal.data.expiresAt)} at {formatTime(reveal.data.expiresAt)}.</li>
          </ol>
          <p className="text-xs text-muted">This window hides itself in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}.</p>
        </div>
      )}
    </Modal>
  );
}
