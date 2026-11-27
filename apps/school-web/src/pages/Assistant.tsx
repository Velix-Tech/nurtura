import clsx from 'clsx';
import { Bot, Send, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, CardHeader, ErrorNote, Loading, PageHeader, Table } from '../components/ui';
import { useAskAssistant, useAssistantAudit, useConfirmAssistantAction } from '../data/queries';
import { can } from '../domain/access';
import { DAILY_BUDGET, SUGGESTIONS } from '../domain/assistant';
import { formatTime } from '../domain/dates';
import { usePersona } from '../session';

type Turn = { from: 'you' | 'assistant'; text: string; lines?: string[]; confirm?: { actionId: string; summary: string }; settled?: string };

export function AssistantPage() {
  const persona = usePersona();
  const ask = useAskAssistant();
  const confirm = useConfirmAssistantAction();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const leader = can(persona, 'classes.view');
  const suggestions = SUGGESTIONS[persona.role === 'parent' ? 'parent' : persona.role === 'teacher' ? 'teacher' : 'leader'] ?? [];
  const send = (question: string) => {
    if (!question.trim()) return;
    setTurns((previous) => [...previous, { from: 'you', text: question }]);
    setDraft('');
    ask.mutate({ persona, question }, { onSuccess: (answer) => setTurns((previous) => [...previous, { from: 'assistant', ...answer }]) });
  };
  const settle = (index: number, actionId: string, ok: boolean) =>
    confirm.mutate({ actionId, personaId: persona.id, confirm: ok }, { onSuccess: () => setTurns((previous) => previous.map((turn, turnIndex) => (turnIndex === index ? { ...turn, settled: ok ? 'Sent. You can see it under Announcements.' : 'Cancelled. Nothing was sent.' } : turn))) });

  return (
    <>
      <PageHeader title="School assistant" subtitle="Ask about your school’s records in plain words. It sees only what your role can see, and it never acts without your confirmation." />
      <p className="mb-6 flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        Demo: questions are matched with simple rules over the same permission-checked tools a language-model assistant would use. Up to {DAILY_BUDGET} questions a day; every question is logged for the school.
      </p>
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="flex min-h-[28rem] flex-col lg:col-span-3">
          <ol className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
            {turns.length === 0 && <li className="text-sm text-muted">Try one of the suggestions, or ask your own question.</li>}
            {turns.map((turn, index) => (
              <li key={index} className={clsx('flex gap-3', turn.from === 'you' && 'flex-row-reverse')}>
                {turn.from === 'assistant' && <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700"><Bot className="size-4" aria-hidden /></span>}
                <div className={clsx('max-w-[85%] rounded-2xl px-4 py-2.5 text-sm', turn.from === 'you' ? 'bg-brand-700 text-white' : 'bg-canvas')}>
                  <p>{turn.text}</p>
                  {turn.lines && turn.lines.length > 0 && <ul className="mt-2 space-y-0.5">{turn.lines.map((line, lineIndex) => <li key={lineIndex}>{line}</li>)}</ul>}
                  {turn.confirm && !turn.settled && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button busy={confirm.isPending} onClick={() => settle(index, turn.confirm!.actionId, true)}>{turn.confirm.summary}</Button>
                      <Button variant="secondary" busy={confirm.isPending} onClick={() => settle(index, turn.confirm!.actionId, false)}>Cancel</Button>
                    </div>
                  )}
                  {turn.settled && <p className="mt-2 font-medium">{turn.settled}</p>}
                </div>
              </li>
            ))}
            {ask.isPending && <li className="text-sm text-muted">Looking that up…</li>}
          </ol>
          <ErrorNote error={ask.error ?? confirm.error} />
          <form className="flex gap-2 border-t border-line p-4" onSubmit={(event) => { event.preventDefault(); send(draft); }}>
            <label htmlFor="ask" className="sr-only">Your question</label>
            <input id="ask" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask a question…" className="min-h-10 flex-1 rounded-lg border border-line px-3 text-[15px] focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100" />
            <Button type="submit" disabled={!draft.trim()} busy={ask.isPending}><Send className="size-4" aria-hidden /> Ask</Button>
          </form>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Try asking" />
            <ul className="space-y-2 p-5">{suggestions.map((suggestion) => <li key={suggestion}><button onClick={() => send(suggestion)} className="w-full rounded-lg border border-line px-3 py-2 text-left text-sm hover:bg-canvas">{suggestion}</button></li>)}</ul>
          </Card>
          {leader && <AuditCard />}
        </div>
      </div>
    </>
  );
}

function AuditCard() {
  const audit = useAssistantAudit();
  if (audit.isLoading) return <Loading />;
  const tone = (outcome: string) => (outcome === 'answered' || outcome === 'confirmed' ? 'ok' : outcome === 'refused' || outcome === 'not_permitted' ? 'warn' : 'neutral');
  return (
    <Card>
      <CardHeader title="Assistant log" subtitle="Every question asked, by anyone at the school" />
      {audit.data!.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No questions yet.</p> : (
        <Table>
          <thead><tr><th>Time</th><th>Question</th><th>Outcome</th></tr></thead>
          <tbody>{audit.data!.slice(0, 12).map((auditEntry, index) => <tr key={index}><td className="tabular-nums text-muted">{formatTime(auditEntry.at)}</td><td className="max-w-48 truncate">{auditEntry.question}</td><td><Badge tone={tone(auditEntry.outcome)}>{auditEntry.outcome.replace('_', ' ')}</Badge></td></tr>)}</tbody>
        </Table>
      )}
    </Card>
  );
}
