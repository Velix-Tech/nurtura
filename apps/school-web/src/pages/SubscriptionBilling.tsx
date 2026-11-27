import { CreditCard, Landmark } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '../components/DatePicker';
import { Badge, Button, Card, CardHeader, ErrorNote, Modal, type Tone } from '../components/ui';
import { usePaySubscriptionInvoice, useSetAutoRenew } from '../data/queries';
import type { Persona, Subscription } from '../data/types';
import { DEMO_TODAY, formatDate } from '../domain/dates';
import { formatNaira } from '../domain/money';
import { ALWAYS_AVAILABLE, remindersUpTo, RESTRICTED, stageOn, type SubscriptionStage } from '../domain/subscription';

const STAGE: Record<SubscriptionStage, { label: string; tone: Tone }> = {
  paid: { label: 'Paid', tone: 'ok' }, upcoming: { label: 'Not yet due', tone: 'neutral' }, due_soon: { label: 'Due soon', tone: 'warn' },
  overdue: { label: 'Overdue: grace period', tone: 'bad' }, restricted: { label: 'Some features paused', tone: 'bad' },
};

/** Next invoice, payment, auto-renewal, and what happens if it is not paid (M16). */
export function SubscriptionBilling({ subscription, persona }: { subscription: Subscription; persona: Persona }) {
  const due = subscription.invoices.find((invoice) => invoice.status === 'due');
  const [paying, setPaying] = useState(false);
  const [paidRef, setPaidRef] = useState<string | null>(null);
  const autoRenew = useSetAutoRenew();
  const [asOf, setAsOf] = useState(DEMO_TODAY);
  const next = due ?? subscription.invoices.at(-1)!;
  const dueOn = next.dueOn ?? subscription.renewsOn;
  const now = stageOn(dueOn, next.status === 'paid', DEMO_TODAY);
  const preview = stageOn(dueOn, false, asOf);
  const reminders = remindersUpTo(dueOn, asOf);

  return (
    <div className="mb-6 grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Next invoice" subtitle={`${next.term} · ${next.number}`} action={<Badge tone={STAGE[now.stage].tone}>{STAGE[now.stage].label}</Badge>} />
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-3xl font-semibold tabular-nums">{formatNaira(next.amountKobo)}</p><p className="text-sm text-muted">{next.status === 'paid' ? `Paid ${formatDate(next.paidOn!)}${next.paymentRef ? ` · ref ${next.paymentRef}` : ''}` : `Due ${formatDate(dueOn)} · ${now.daysToDue} days from today`}</p></div>
            {next.status === 'due' && <Button onClick={() => setPaying(true)}>Pay now</Button>}
          </div>
          {paidRef && <p role="status" className="text-sm text-ok">Payment received (simulated). Reference {paidRef}. A receipt has been emailed to the proprietor.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-canvas px-4 py-3 text-sm">
            <div>
              <p className="font-medium">Automatic renewal</p>
              <p className="text-muted">{subscription.savedMethod ? `Charges ${subscription.savedMethod.label} on the due date. Reminders still go out.` : 'Save a card when you next pay to turn this on.'}</p>
            </div>
            <button role="switch" aria-checked={subscription.autoRenew} aria-label="Automatic renewal" disabled={autoRenew.isPending} onClick={() => autoRenew.mutate(!subscription.autoRenew)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${subscription.autoRenew ? 'bg-brand-700' : 'bg-slate-300'}`}>
              <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${subscription.autoRenew ? 'left-5.5' : 'left-0.5'}`} />
            </button>
          </div>
          <ErrorNote error={autoRenew.error} />
        </div>
      </Card>
      <Card>
        <CardHeader title="If an invoice is not paid" subtitle="Reminders first, then a call. Features pause only after the grace period, and your data stays yours." />
        <div className="space-y-4 p-5 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-muted">Preview as of</span>
            <div className="w-56"><DatePicker label="Preview date" value={asOf} onChange={setAsOf} min="2026-11-20" max="2027-03-31" /></div>
            <Badge tone={STAGE[preview.stage].tone}>{STAGE[preview.stage].label}</Badge>
          </div>
          <ol className="space-y-1.5 border-l border-line pl-4">
            {reminders.length === 0 ? <li className="text-muted">No reminders yet. The first goes out on {formatDate(remindersUpTo(dueOn, '2099-01-01')[0]!.on)}.</li> : reminders.map((reminder) => <li key={reminder.on}><span className="font-medium">{formatDate(reminder.on, { day: 'numeric', month: 'short' })}</span> · {reminder.message} <span className="text-muted">({reminder.channel})</span></li>)}
          </ol>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><p className="mb-1 font-medium">Paused from {formatDate(preview.restrictsOn, { day: 'numeric', month: 'short' })}</p><ul className="list-disc space-y-0.5 pl-4 text-muted">{RESTRICTED.map((feature) => <li key={feature}>{feature}</li>)}</ul></div>
            <div><p className="mb-1 font-medium">Always available</p><ul className="list-disc space-y-0.5 pl-4 text-muted">{ALWAYS_AVAILABLE.map((feature) => <li key={feature}>{feature}</li>)}</ul></div>
          </div>
        </div>
      </Card>
      {paying && due && <PayModal invoiceId={due.id} amount={due.amountKobo} persona={persona} onClose={() => setPaying(false)} onPaid={(ref) => { setPaying(false); setPaidRef(ref); }} />}
    </div>
  );
}

function PayModal({ invoiceId, amount, persona, onClose, onPaid }: { invoiceId: string; amount: number; persona: Persona; onClose: () => void; onPaid: (ref: string) => void }) {
  const pay = usePaySubscriptionInvoice();
  const [method, setMethod] = useState<'card' | 'transfer'>('card');
  const [save, setSave] = useState(true);
  return (
    <Modal open title={`Pay ${formatNaira(amount)}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={pay.isPending} onClick={() => pay.mutate({ invoiceId, method, saveCard: save, actorId: persona.staffId ?? persona.id }, { onSuccess: onPaid })}>Continue to payment</Button></>}>
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">Demo: the payment partner is simulated and no money moves. In the live product you complete payment on the partner’s secure page, and Nurtura confirms it from the partner’s signed notification.</p>
      <div role="radiogroup" aria-label="Payment method" className="grid gap-2 sm:grid-cols-2">
        {([['card', 'Card', CreditCard], ['transfer', 'Bank transfer', Landmark]] as const).map(([paymentMethod, label, Icon]) => (
          <button key={paymentMethod} role="radio" aria-checked={method === paymentMethod} onClick={() => setMethod(paymentMethod)} className={`flex min-h-12 items-center gap-2 rounded-xl border px-4 text-left text-sm ${method === paymentMethod ? 'border-brand-700 bg-brand-50' : 'border-line hover:bg-canvas'}`}><Icon className="size-4" aria-hidden />{label}</button>
        ))}
      </div>
      {method === 'card' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={save} onChange={(event) => setSave(event.target.checked)} />Save this card for automatic renewal</label>}
      <ErrorNote error={pay.error} />
    </Modal>
  );
}
