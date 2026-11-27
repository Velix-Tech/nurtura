import { Download, Info } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, CardHeader, ErrorNote, Loading, PageHeader, Stat, Table } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useSubscription } from '../data/queries';
import { can } from '../domain/access';
import { formatDate } from '../domain/dates';
import { formatNaira } from '../domain/money';
import { usePersona } from '../session';
import { SubscriptionBilling } from './SubscriptionBilling';

/** The school's Nurtura subscription (PRD §4.16): per student and per staff member, per term; messaging included. */
export function SubscriptionPage() {
  const persona = usePersona();
  const lookups = useLookups();
  const subscriptionQuery = useSubscription();
  const [exported, setExported] = useState(false);
  if (!can(persona, 'subscription.view')) return <ErrorNote error={new Error('Only the proprietor manages the subscription.')} />;
  if (subscriptionQuery.isLoading || !lookups.ready) return <Loading />;
  const subscription = subscriptionQuery.data!;
  const students = subscription.perCampus.reduce((total, campusUsage) => total + campusUsage.students, 0);
  const staff = subscription.perCampus.reduce((total, campusUsage) => total + campusUsage.staff, 0);
  const termCost = students * subscription.perStudentKobo + staff * subscription.perStaffKobo;
  const allowance = students * subscription.smsUnitsPerStudent;
  const usedPct = Math.min(100, Math.round((subscription.usageThisTerm.sms / allowance) * 100));

  return (
    <>
      <PageHeader title="Subscription" subtitle={`${subscription.planName} plan · ${lookups.school?.currentTerm}`} actions={<Badge tone="ok">Active · renews {formatDate(subscription.renewsOn)}</Badge>} />
      <p className="mb-6 flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        Prices shown are illustrative while pricing is finalised: {formatNaira(subscription.perStudentKobo)} per student and {formatNaira(subscription.perStaffKobo)} per staff member, per term. SMS, WhatsApp, email and push messages are included.
      </p>
      <SubscriptionBilling subscription={subscription} persona={persona} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students billed this term" value={students} hint={`Counted on ${formatDate(subscription.snapshotDate)}`} />
        <Stat label="Staff billed this term" value={staff} />
        <Stat label="This term" value={formatNaira(termCost)} hint="Paid" tone="ok" />
        <Stat label="SMS used (fair use)" value={`${usedPct}%`} hint={`${subscription.usageThisTerm.sms.toLocaleString()} of ${allowance.toLocaleString()} included`} tone={usedPct >= 80 ? 'warn' : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Billable count by campus" subtitle={`Snapshot taken ${formatDate(subscription.snapshotDate)}: active students and staff only. Parents are never billed.`} />
          <Table>
            <thead><tr><th>Campus</th><th className="text-right">Students</th><th className="text-right">Staff</th><th className="text-right">Amount</th></tr></thead>
            <tbody className="tabular-nums">
              {subscription.perCampus.map((campusUsage) => (
                <tr key={campusUsage.campusId}>
                  <td className="font-medium">{lookups.campusName(campusUsage.campusId)}</td>
                  <td className="text-right">{campusUsage.students}</td>
                  <td className="text-right">{campusUsage.staff}</td>
                  <td className="text-right">{formatNaira(campusUsage.students * subscription.perStudentKobo + campusUsage.staff * subscription.perStaffKobo)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Messages this term" subtitle="Included in your subscription" />
          <div className="space-y-4 p-5">
            <div>
              <div className="mb-1 flex justify-between text-sm"><span>SMS</span><span className="tabular-nums text-muted">{subscription.usageThisTerm.sms.toLocaleString()} / {allowance.toLocaleString()}</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-brand-600" style={{ width: `${usedPct}%` }} /></div>
            </div>
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div><dt className="text-muted">Push</dt><dd className="font-semibold tabular-nums">{subscription.usageThisTerm.push.toLocaleString()}</dd></div>
              <div><dt className="text-muted">Email</dt><dd className="font-semibold tabular-nums">{subscription.usageThisTerm.email.toLocaleString()}</dd></div>
              <div><dt className="text-muted">WhatsApp</dt><dd className="font-semibold tabular-nums">{subscription.usageThisTerm.whatsapp.toLocaleString()}</dd></div>
            </dl>
            <p className="text-xs text-muted">Nurtura sends through the app first and uses SMS for parents without it. Emergency notices, absence alerts and sign-in codes are never limited.</p>
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Invoices" />
        <Table>
          <thead><tr><th>Invoice</th><th>Term</th><th className="text-right">Amount</th><th>Status</th></tr></thead>
          <tbody>
            {subscription.invoices.map((invoice) => (
              <tr key={invoice.id}>
                <td className="font-mono text-xs">{invoice.number}</td>
                <td>{invoice.term}</td>
                <td className="text-right tabular-nums">{formatNaira(invoice.amountKobo)}</td>
                <td>{invoice.status === 'paid' ? <Badge tone="ok">Paid {formatDate(invoice.paidOn!)}</Badge> : <Badge tone="warn">Due {invoice.dueOn ? formatDate(invoice.dueOn) : ''}</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card className="mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="text-sm">
          <p className="font-medium">Your school's data belongs to your school</p>
          <p className="text-muted">You can export everything at any time, whatever your subscription status.</p>
        </div>
        <Button variant="secondary" onClick={() => setExported(true)}><Download className="size-4" aria-hidden /> Request full export</Button>
      </Card>
      {exported && <p role="status" className="mt-3 text-sm text-ok">Export requested (simulated). In the live product a download link arrives when the export is ready.</p>}
    </>
  );
}
