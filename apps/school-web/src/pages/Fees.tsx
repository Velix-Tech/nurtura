import { Landmark } from 'lucide-react';
import { useState } from 'react';
import { SortHeader, useSort } from '../components/sorting';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, InfoTip, Input, Loading, Modal, PageHeader, Stat, Table, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAllLedger, useBank, useConfirmEvidence, useEvidence, useGuardian, useLedger, useRejectEvidence, useStudents, useSubmitEvidence } from '../data/queries';
import type { EvidenceStatus, PaymentEvidence, Student } from '../data/types';
import { DatePicker } from '../components/DatePicker';
import { DEMO_TODAY, formatDate } from '../domain/dates';
import { balanceOf, feeState, formatNaira } from '../domain/money';
import { InvoiceHistory } from '../components/InvoiceHistory';
import { usePersona, useSession } from '../session';

const EVIDENCE: Record<EvidenceStatus, { label: string; tone: Tone }> = {
  submitted: { label: 'Awaiting bursar confirmation', tone: 'warn' },
  confirmed: { label: 'Confirmed', tone: 'ok' },
  rejected: { label: 'Not accepted', tone: 'bad' },
  clarification_requested: { label: 'Clarification requested', tone: 'info' },
};

export function FeesPage() {
  const persona = usePersona();
  if (persona.role === 'parent' || persona.role === 'adult_student') return <ParentFees />;
  return <SchoolFees />;
}

// Parent -----------------------------------------------------------------------------------------

function ParentFees() {
  const persona = usePersona();
  const guardian = useGuardian(persona.guardianId ?? '');
  const students = useStudents({});
  const bank = useBank();
  const adult = persona.role === 'adult_student';
  if ((!adult && guardian.isLoading) || students.isLoading || bank.isLoading) return <Loading />;
  const ids = adult ? [persona.studentId ?? ''] : guardian.data?.studentIds ?? [];
  const children = (students.data ?? []).filter((student) => ids.includes(student.id));

  return (
    <>
      <PageHeader title="Fees" subtitle="Pay directly into the school's bank account, then upload your transfer details" />
      <Card className="mb-6 flex flex-wrap items-center gap-4 p-5">
        <span className="rounded-lg bg-brand-50 p-2.5 text-brand-700"><Landmark className="size-6" aria-hidden /></span>
        <div className="text-sm">
          <p className="font-medium">School bank account</p>
          <p className="text-muted">{bank.data?.bankName} · {bank.data?.accountName} · <span className="font-mono text-ink">{bank.data?.accountNumber}</span></p>
        </div>
        <p className="w-full text-xs text-muted sm:ml-auto sm:w-auto">Nurtura never handles your money. The bursar confirms each payment against the school's bank statement.</p>
      </Card>
      <div className="space-y-6">
        {children.map((child) => <ChildFees key={child.id} student={child} readOnly={adult} />)}
      </div>
    </>
  );
}

function ChildFees({ student, readOnly = false }: { student: Student; readOnly?: boolean }) {
  const lookups = useLookups();
  const ledger = useLedger(student.id);
  const evidence = useEvidence({ studentId: student.id });
  const [uploading, setUploading] = useState(false);
  if (ledger.isLoading || evidence.isLoading) return <Loading />;
  const balance = balanceOf(ledger.data ?? []);
  const state = feeState(ledger.data ?? []);
  const awaiting = (evidence.data ?? []).some((paymentEvidence) => paymentEvidence.status === 'submitted');

  return (
    <Card>
      <CardHeader
        title={`${student.firstName} ${student.lastName}`}
        subtitle={`${lookups.className(student.classGroupId)} · invoices and payments by term`}
        action={
          <div className="text-right">
            <p className="text-xs text-muted">Outstanding</p>
            <p className="text-xl font-semibold tabular-nums">{formatNaira(Math.max(0, balance))}</p>
          </div>
        }
      />
      {lookups.school && <InvoiceHistory entries={ledger.data ?? []} session={lookups.school.session} />}
      {(evidence.data ?? []).length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {evidence.data!.map((paymentEvidence) => (
            <li key={paymentEvidence.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
              <span>Transfer {paymentEvidence.bankReference} · {formatNaira(paymentEvidence.amountKobo)} on {formatDate(paymentEvidence.paidOn)}{paymentEvidence.reviewNote && <span className="block text-muted">School: {paymentEvidence.reviewNote}</span>}</span>
              <Badge tone={EVIDENCE[paymentEvidence.status].tone}>{EVIDENCE[paymentEvidence.status].label}</Badge>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
        <Badge tone={state === 'paid' ? 'ok' : state === 'unpaid' ? 'bad' : 'warn'}>{state === 'paid' ? 'Fully paid' : state === 'unpaid' ? 'Unpaid' : state === 'in_credit' ? 'In credit' : 'Part paid'}</Badge>
        {readOnly ? (
          <span className="text-xs text-muted">Payments are made into the school's account by your parent or guardian.</span>
        ) : balance > 0 && (
          <Button variant="secondary" disabled={awaiting} onClick={() => setUploading(true)}>
            {awaiting ? 'Payment awaiting confirmation' : 'I have paid: upload details'}
          </Button>
        )}
      </div>
      {uploading && <EvidenceModal student={student} balance={balance} onClose={() => setUploading(false)} />}
    </Card>
  );
}

function EvidenceModal({ student, balance, onClose }: { student: Student; balance: number; onClose: () => void }) {
  const persona = usePersona();
  const submit = useSubmitEvidence();
  const [amount, setAmount] = useState(String(balance / 100));
  const [ref, setRef] = useState('');
  const [paidOn, setPaidOn] = useState(DEMO_TODAY);
  const naira = Number(amount.replace(/[,\s]/g, ''));
  const valid = Number.isFinite(naira) && naira > 0 && ref.trim().length >= 4;

  return (
    <Modal
      open
      title={`Payment for ${student.firstName}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!valid}
            busy={submit.isPending}
            onClick={() =>
              submit.mutate(
                { studentId: student.id, guardianId: persona.guardianId!, amountKobo: Math.round(naira * 100), bankReference: ref.trim(), paidOn, payerName: persona.fullName },
                { onSuccess: onClose },
              )
            }
          >
            Submit for confirmation
          </Button>
        </>
      }
    >
      <Field label="Amount paid (₦)">{(id) => <Input id={id} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />}</Field>
      <Field label="Bank transfer reference" hint="As shown on your bank receipt or app">{(id) => <Input id={id} value={ref} onChange={(event) => setRef(event.target.value)} placeholder="e.g. TRF/482913" />}</Field>
      <Field label="Date paid">{(id) => <DatePicker id={id} value={paidOn} onChange={setPaidOn} min="2026-08-01" max={DEMO_TODAY} />}</Field>
      <p className="rounded-lg bg-canvas px-3 py-2 text-xs text-muted">Receipt photo upload arrives with secure file storage. Your balance changes only after the bursar confirms the money reached the school's account.</p>
      <ErrorNote error={submit.error} />
    </Modal>
  );
}

// School (bursar, proprietor) ----------------------------------------------------------------------

function SchoolFees() {
  const persona = usePersona();
  const { campusId } = useSession();
  const lookups = useLookups();
  const students = useStudents({ campusId });
  const ledger = useAllLedger();
  const queue = useEvidence({ status: 'submitted' });
  const clarifications = useEvidence({ status: 'clarification_requested' });
  const isBursar = persona.role === 'bursar';
  const [lastReceipt, setLastReceipt] = useState<string | null>(null);
  const inScope = new Map((students.data ?? []).map((student) => [student.id, student]));
  const studentOf = (paymentEvidence: PaymentEvidence) => inScope.get(paymentEvidence.studentId)!;
  // Evidence arrives oldest submission first, so the longest-waiting parent is checked first.
  const { sorted: waiting, header } = useSort((queue.data ?? []).filter((paymentEvidence) => inScope.has(paymentEvidence.studentId)), {
    submitted: (paymentEvidence) => paymentEvidence.submittedAt,
    student: (paymentEvidence) => `${studentOf(paymentEvidence).firstName} ${studentOf(paymentEvidence).lastName}`,
    className: (paymentEvidence) => lookups.className(studentOf(paymentEvidence).classGroupId),
    amount: (paymentEvidence) => paymentEvidence.amountKobo,
    paidOn: (paymentEvidence) => paymentEvidence.paidOn,
  }, { key: 'submitted', direction: 'asc' });
  if (students.isLoading || ledger.isLoading || queue.isLoading || !lookups.ready) return <Loading />;

  const scoped = (ledger.data ?? []).filter((ledgerEntry) => inScope.has(ledgerEntry.studentId));
  const billed = scoped.filter((ledgerEntry) => ledgerEntry.kind === 'invoice').reduce((total, ledgerEntry) => total + ledgerEntry.amountKobo, 0);
  const collected = -scoped.filter((ledgerEntry) => ledgerEntry.kind === 'payment').reduce((total, ledgerEntry) => total + ledgerEntry.amountKobo, 0);

  return (
    <>
      <PageHeader title="Fees" subtitle={`${campusId ? lookups.campusName(campusId) : 'All campuses'} · ${lookups.school?.currentTerm}`} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Billed" value={formatNaira(billed)} />
        <Stat label="Collected (confirmed)" value={formatNaira(collected)} tone="ok" hint={billed ? `${Math.round((collected / billed) * 100)}% of billed` : undefined} />
        <Stat label="Outstanding" value={formatNaira(billed - collected)} tone="warn" />
        <Stat label="Awaiting confirmation" value={waiting.length} tone={waiting.length ? 'warn' : 'ok'} hint={`${(clarifications.data ?? []).length} waiting on parents`} />
      </div>
      {lastReceipt && (
        <p role="status" className="mt-6 rounded-lg bg-green-50 px-4 py-3 text-sm text-ok">
          Payment confirmed. {lastReceipt} The parent's statement and balance are updated.
        </p>
      )}
      <Card className="mt-6">
        <CardHeader title="Payment evidence to review" subtitle={isBursar ? 'Check each transfer against the school bank statement before confirming' : 'Reviewed by the bursar'} />
        {waiting.length === 0 ? (
          <EmptyState title="Nothing waiting">New evidence from parents appears here.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <SortHeader {...header('student')}>Student</SortHeader>
                <SortHeader {...header('className')} className="hidden md:table-cell">Class</SortHeader>
                <SortHeader {...header('amount')}>Amount</SortHeader>
                <th className="hidden sm:table-cell"><span className="inline-flex items-center gap-1">Reference <InfoTip label="About Reference">The bank transfer reference the parent copied from their bank receipt or app. Find this reference and the exact amount on the school’s bank statement before confirming.</InfoTip></span></th>
                <SortHeader {...header('paidOn')} className="hidden lg:table-cell">Paid on</SortHeader>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {waiting.map((paymentEvidence) => {
                const student = studentOf(paymentEvidence);
                return (
                  <tr key={paymentEvidence.id}>
                    <td><span className="font-medium">{student.firstName} {student.lastName}</span><span className="block text-xs text-muted">Payer: {paymentEvidence.payerName}</span></td>
                    <td className="hidden text-muted md:table-cell">{lookups.className(student.classGroupId)}</td>
                    <td className="tabular-nums">{formatNaira(paymentEvidence.amountKobo)}</td>
                    <td className="hidden font-mono text-xs sm:table-cell">{paymentEvidence.bankReference}</td>
                    <td className="hidden lg:table-cell">{formatDate(paymentEvidence.paidOn)}</td>
                    <td className="text-right">{isBursar ? <ReviewActions evidence={paymentEvidence} student={student} onConfirmed={(receipt) => setLastReceipt(`Receipt ${receipt} issued to ${student.firstName} ${student.lastName}.`)} /> : <Badge tone="warn">Awaiting bursar</Badge>}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

function ReviewActions({ evidence, student, onConfirmed }: { evidence: PaymentEvidence; student: Student; onConfirmed: (receiptNo: string) => void }) {
  const persona = usePersona();
  const confirm = useConfirmEvidence();
  const reject = useRejectEvidence();
  const [mode, setMode] = useState<'confirm' | 'reject' | null>(null);
  const [checked, setChecked] = useState(false);
  const [note, setNote] = useState('');
  const close = () => { setMode(null); setChecked(false); setNote(''); };

  return (
    <span className="inline-flex gap-1">
      <Button variant="ghost" onClick={() => setMode('reject')}>Query</Button>
      <Button onClick={() => setMode('confirm')}>Confirm</Button>
      {mode === 'confirm' && (
        <Modal open title="Confirm payment" onClose={close} footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button disabled={!checked} busy={confirm.isPending} onClick={() => confirm.mutate({ id: evidence.id, actorId: persona.staffId ?? persona.id }, { onSuccess: (receipt) => { close(); onConfirmed(receipt); } })}>Confirm and issue receipt</Button></>}>
          <p className="text-sm">{formatNaira(evidence.amountKobo)} for {student.firstName} {student.lastName}, reference <span className="font-mono">{evidence.bankReference}</span>, paid {formatDate(evidence.paidOn)}.</p>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={checked} onChange={(event) => setChecked(event.target.checked)} />
            I have found this exact amount and reference on the school's bank statement.
          </label>
          <p className="text-xs text-muted">Confirming posts the payment to the ledger and issues a numbered receipt. It can only be undone by a recorded reversal.</p>
          <ErrorNote error={confirm.error} />
        </Modal>
      )}
      {mode === 'reject' && (
        <Modal open title="Query this payment" onClose={close} footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button variant="secondary" disabled={note.trim().length < 8} busy={reject.isPending} onClick={() => reject.mutate({ id: evidence.id, note, actorId: persona.staffId ?? persona.id, status: 'clarification_requested' }, { onSuccess: close })}>Ask parent to clarify</Button><Button variant="danger" disabled={note.trim().length < 8} busy={reject.isPending} onClick={() => reject.mutate({ id: evidence.id, note, actorId: persona.staffId ?? persona.id, status: 'rejected' }, { onSuccess: close })}>Not accepted</Button></>}>
          <Field label="Message to the parent" hint="Required. For example: the reference is not on our statement; please send the full bank receipt.">
            {(id) => <Textarea id={id} rows={3} value={note} onChange={(event) => setNote(event.target.value)} />}
          </Field>
          <ErrorNote error={reject.error} />
        </Modal>
      )}
    </span>
  );
}
