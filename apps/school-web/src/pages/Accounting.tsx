import clsx from 'clsx';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DatePicker } from '../components/DatePicker';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, InfoTip, Input, Loading, PageHeader, Select, Stat, Table, Textarea } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAccountingJournal, useAddPlanAction, useConfirmEvidence, useImprovementPlans, useMatchBankStatement, useRegionalCell, useSampleStatement, useSetCellOptIn, useStaff, useToggleAction } from '../data/queries';
import type { PlanMeasure } from '../data/types';
import { toCsv } from '../domain/accounting';
import { DEMO_TODAY, formatDate } from '../domain/dates';
import { formatNaira } from '../domain/money';
import { usePersona } from '../session';

// Accounting export and bank matching (M24) -------------------------------------------------------------------------

export function AccountingPage() {
  const [tab, setTab] = useState<'export' | 'bank'>('bank');
  return (
    <>
      <PageHeader title="Accounting" subtitle="Match bank statements to parents’ payment details, and export the fee ledger for your accountant." />
      <div role="tablist" aria-label="Sections" className="mb-6 flex gap-1 rounded-xl border border-line bg-white p-1">
        {([['bank', 'Bank-statement matching'], ['export', 'Accounting export']] as const).map(([tabKey, tabLabel]) => <button key={tabKey} role="tab" aria-selected={tab === tabKey} onClick={() => setTab(tabKey)} className={clsx('min-h-10 rounded-lg px-4 text-sm font-medium', tab === tabKey ? 'bg-brand-700 text-white' : 'hover:bg-canvas')}>{tabLabel}</button>)}
      </div>
      {tab === 'bank' ? <BankMatching /> : <ExportTab />}
    </>
  );
}

function ExportTab() {
  const [from, setFrom] = useState('2026-09-01');
  const [to, setTo] = useState(DEMO_TODAY);
  const journal = useAccountingJournal(from, to);
  if (journal.isLoading) return <Loading />;
  const lines = journal.data!;
  const totalDebit = lines.reduce((total, line) => total + line.debitKobo, 0), totalCredit = lines.reduce((total, line) => total + line.creditKobo, 0);
  const byAccount = [...new Set(lines.map((line) => line.account))].sort().map((account) => ({ account, net: lines.filter((line) => line.account === account).reduce((total, line) => total + line.debitKobo - line.creditKobo, 0) }));
  const download = () => {
    const csv = toCsv([['Date', 'Reference', 'Account', 'Debit (NGN)', 'Credit (NGN)', 'Student ID', 'Description'], ...lines.map((line) => [line.date, line.reference, line.account, (line.debitKobo / 100).toFixed(2), (line.creditKobo / 100).toFixed(2), line.studentId, line.description])]);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `nurtura-journal-${from}-to-${to}.csv` });
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-end gap-3 p-5">
        <div className="w-52"><Field label="From">{(id) => <DatePicker id={id} value={from} onChange={setFrom} max={to} />}</Field></div>
        <div className="w-52"><Field label="To">{(id) => <DatePicker id={id} value={to} onChange={setTo} min={from} max={DEMO_TODAY} />}</Field></div>
        <Button onClick={download} disabled={!lines.length}><Download className="size-4" aria-hidden /> Download CSV</Button>
        <p className="text-xs text-muted">Double-entry journal: works with most accounting packages. Spreadsheet formulas in descriptions are neutralised.</p>
      </Card>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Journal lines" value={lines.length} />
        <Stat label="Total debits" value={formatNaira(totalDebit)} />
        <Stat label="Balanced" value={totalDebit === totalCredit ? 'Yes' : 'No'} tone={totalDebit === totalCredit ? 'ok' : 'bad'} hint={`Credits ${formatNaira(totalCredit)}`} />
      </div>
      <Card>
        <CardHeader title="Trial balance for the period" />
        <Table>
          <thead><tr><th>Account</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead>
          <tbody className="tabular-nums">{byAccount.map((accountTotal) => <tr key={accountTotal.account}><td className="font-sans">{accountTotal.account}</td><td className="text-right">{accountTotal.net > 0 ? formatNaira(accountTotal.net) : ''}</td><td className="text-right">{accountTotal.net < 0 ? formatNaira(-accountTotal.net) : ''}</td></tr>)}</tbody>
        </Table>
      </Card>
    </div>
  );
}

function BankMatching() {
  const persona = usePersona();
  const match = useMatchBankStatement();
  const sample = useSampleStatement();
  const confirm = useConfirmEvidence();
  const [text, setText] = useState('');
  const [done, setDone] = useState<Set<string>>(new Set());
  const result = match.data;
  const confirmOne = (id: string) => confirm.mutate({ id, actorId: persona.staffId ?? persona.id }, { onSuccess: () => setDone((previous) => new Set(previous).add(id)) });
  return (
    <div className="space-y-6">
      <Card className="space-y-3 p-5">
        <Field label="Bank statement lines" hint="Paste from your bank’s CSV export: date,amount,narration. Money out is ignored.">{(id) => <Textarea id={id} rows={7} className="font-mono text-xs" value={text} onChange={(event) => setText(event.target.value)} placeholder="2026-11-24,465000.00,NIP/TRF/123456/CHIOMA EZE" />}</Field>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!text.trim()} busy={match.isPending} onClick={() => match.mutate(text)}>Match</Button>
          <Button variant="secondary" busy={sample.isPending} onClick={() => sample.mutate(undefined, { onSuccess: (sampleText) => setText(sampleText) })}>Load a sample statement</Button>
        </div>
        <ErrorNote error={match.error} />
      </Card>
      {result && (
        <Card>
          <CardHeader title="Matches" subtitle="Nothing is confirmed until you confirm it. Each confirmation issues the parent’s receipt." />
          {result.errors.length > 0 && <p className="border-b border-line bg-amber-50 px-5 py-2 text-xs text-amber-900">{result.errors.join(' · ')}</p>}
          {result.matches.length === 0 ? <EmptyState title="No money-in lines found" /> : (
            <Table>
              <thead><tr><th>Statement</th><th className="text-right">Amount</th><th>Matched to <InfoTip label="About matching">The parent’s payment proof this bank line seems to pay: same amount, and the bank reference (or else the payer’s name) appears in the statement line. Nothing is recorded until you confirm it.</InfoTip></th><th /></tr></thead>
              <tbody>
                {result.matches.map((bankMatch, index) => (
                  <tr key={index}>
                    <td><span className="block font-mono text-xs">{bankMatch.line.narration}</span><span className="text-xs text-muted">{formatDate(bankMatch.line.date)}</span></td>
                    <td className="text-right tabular-nums">{formatNaira(bankMatch.line.amountKobo)}</td>
                    <td>{bankMatch.evidence ? <><span className="font-medium">{bankMatch.evidence.student}</span><span className="block text-xs text-muted">{bankMatch.evidence.payerName} · {bankMatch.evidence.bankReference}</span><Badge tone={bankMatch.confidence === 'reference' ? 'ok' : 'warn'}>{bankMatch.confidence === 'reference' ? 'Reference matches' : 'Amount and name: check'}</Badge></> : <Badge>No match: check manually</Badge>}</td>
                    <td className="text-right">{bankMatch.evidenceId && (done.has(bankMatch.evidenceId) ? <Badge tone="ok">Confirmed</Badge> : bankMatch.evidence?.status === 'submitted' ? <Button variant="secondary" busy={confirm.isPending} onClick={() => confirmOne(bankMatch.evidenceId!)}>Confirm payment</Button> : <span className="text-xs text-muted">Awaiting the parent’s reply</span>)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <ErrorNote error={confirm.error} />
        </Card>
      )}
    </div>
  );
}

// Improvement plans and regional cells (M24) -------------------------------------------------------------------------

const MEASURE: Record<PlanMeasure, string> = { attendance: 'Attendance', ca_average: 'CA average', fees_collected: 'Fees collected' };

export function ImprovementPage() {
  const persona = usePersona();
  const lookups = useLookups();
  const plans = useImprovementPlans();
  const cell = useRegionalCell();
  const staff = useStaff();
  const toggle = useToggleAction();
  const add = useAddPlanAction();
  const optIn = useSetCellOptIn();
  const [draft, setDraft] = useState<Record<string, { text: string; owner: string }>>({});
  if (plans.isLoading || cell.isLoading || staff.isLoading || !lookups.ready) return <Loading />;
  const regionalCell = cell.data!;
  const chart = (Object.keys(MEASURE) as PlanMeasure[]).map((planMeasure) => ({ measure: MEASURE[planMeasure], Ours: regionalCell.ours[planMeasure], 'Cell median': regionalCell.medians?.[planMeasure] ?? null }));
  const leaders = staff.data!.filter((staffMember) => staffMember.hasLogin && staffMember.role !== 'Non-teaching');
  return (
    <>
      <PageHeader title="Improvement" subtitle="The school’s improvement plan, tracked against live figures, and optional anonymous benchmarks with nearby Nurtura schools." />
      {plans.data!.map((plan) => (
        <div key={plan.id} className="mb-8 space-y-4">
          <h2 className="font-semibold">{plan.title} <span className="font-normal text-muted">· {plan.period}</span></h2>
          <div className="grid gap-4 lg:grid-cols-3">
            {plan.goals.map((goal) => {
              const progress = Math.max(0, Math.min(100, Math.round(((goal.current - goal.baseline) / (goal.target - goal.baseline)) * 100)));
              const goalDraft = draft[goal.id] ?? { text: '', owner: leaders[0]?.id ?? '' };
              return (
                <Card key={goal.id} className="flex flex-col">
                  <CardHeader title={goal.area} subtitle={`${MEASURE[goal.measure]}: ${goal.baseline}% → target ${goal.target}%`} />
                  <div className="space-y-2 px-5 pt-4 text-sm">
                    <div className="flex justify-between"><span>Now {goal.current}%</span><span className="text-muted">{progress}% of the way</span></div>
                    <div className="h-2 rounded-full bg-canvas"><div className="h-full rounded-full bg-brand-600" style={{ width: `${progress}%` }} /></div>
                  </div>
                  <ul className="flex-1 space-y-2 px-5 py-4 text-sm">
                    {goal.actions.map((action) => (
                      <li key={action.id} className="flex items-start gap-2">
                        <input type="checkbox" aria-label={action.text} className="mt-1 size-4 accent-brand-700" checked={action.done} disabled={toggle.isPending && toggle.variables?.actionId === action.id} onChange={() => toggle.mutate({ planId: plan.id, goalId: goal.id, actionId: action.id })} />
                        <span><span className={clsx(action.done && 'text-muted line-through')}>{action.text}</span><span className="block text-xs text-muted">{lookups.staffName(action.owner)} · by {formatDate(action.due, { day: 'numeric', month: 'short' })}{action.done ? ' · done' : ''}</span></span>
                      </li>
                    ))}
                  </ul>
                  <div className="space-y-2 border-t border-line p-4">
                    <Input aria-label={`New action for ${goal.area}`} placeholder="Add an action" value={goalDraft.text} onChange={(event) => setDraft((previous) => ({ ...previous, [goal.id]: { ...goalDraft, text: event.target.value } }))} />
                    <div className="flex gap-2">
                      <div className="flex-1"><Select size="sm" label="Owner" value={goalDraft.owner} onValueChange={(value) => setDraft((previous) => ({ ...previous, [goal.id]: { ...goalDraft, owner: value } }))} options={leaders.map((leader) => ({ value: leader.id, label: leader.fullName }))} /></div>
                      <Button variant="secondary" busy={add.isPending} onClick={() => add.mutate({ planId: plan.id, goalId: goal.id, input: { text: goalDraft.text, owner: goalDraft.owner, due: '2026-12-11' } }, { onSuccess: () => setDraft((previous) => ({ ...previous, [goal.id]: { ...goalDraft, text: '' } })) })}>Add</Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
          <ErrorNote error={toggle.error ?? add.error} />
        </div>
      ))}
      <Card>
        <CardHeader
          title={`Regional benchmark: ${regionalCell.name}`}
          subtitle={`${regionalCell.schools} Nurtura schools. Only medians are shared, never a single school’s figures or any child’s data.`}
          action={persona.role === 'proprietor' && <Button variant={regionalCell.optedIn ? 'secondary' : 'primary'} busy={optIn.isPending} onClick={() => optIn.mutate({ on: !regionalCell.optedIn, by: persona.staffId ?? persona.id })}>{regionalCell.optedIn ? 'Stop sharing' : 'Join and compare'}</Button>}
        />
        {!regionalCell.medians ? (
          <p className="p-5 text-sm text-muted">Your school isn’t sharing benchmarks. If the proprietor opts in, BrightPath’s school-level figures join the cell’s anonymous medians, and you see the medians here.</p>
        ) : (
          <div className="h-72 p-5" role="img" aria-label={chart.map((chartRow) => `${chartRow.measure}: ours ${chartRow.Ours}%, cell median ${chartRow['Cell median']}%`).join('; ')}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid stroke="var(--color-line)" vertical={false} />
                <XAxis dataKey="measure" tick={{ fontSize: 12, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} tickFormatter={(value: number) => `${value}%`} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} />
                <Tooltip formatter={(value) => `${value}%`} contentStyle={{ borderRadius: 8, border: '1px solid var(--color-line)', fontSize: 13 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Ours" fill="var(--color-brand-600)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="Cell median" fill="#94a3b8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <ErrorNote error={optIn.error} />
      </Card>
    </>
  );
}
