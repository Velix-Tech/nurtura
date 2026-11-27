import clsx from 'clsx';
import { ArrowLeft, LifeBuoy, ShieldQuestion } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Select, Textarea, type Tone } from '../components/ui';
import { useCreateTicket, useDecideAccess, useReplyTicket, useTickets } from '../data/queries';
import type { SupportTicket, TicketStatus } from '../data/types';
import { can } from '../domain/access';
import { formatDate, formatTime } from '../domain/dates';
import { usePersona } from '../session';

const STATUS: Record<TicketStatus, { label: string; tone: Tone }> = {
  new: { label: 'New', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'warn' },
  waiting_on_school: { label: 'Waiting on you', tone: 'brand' },
  resolved: { label: 'Resolved', tone: 'ok' },
};
const SEVERITY: Record<SupportTicket['severity'], string> = { low: 'Low', normal: 'Normal', high: 'High: blocking some work', urgent: 'Urgent: school-wide problem' };
const CATEGORY: Record<SupportTicket['category'], string> = { technical: 'Something is not working', data: 'Incorrect data', training: 'Training request', feature: 'Suggestion', billing: 'Billing or subscription', security: 'Security concern' };

export function SupportPage() {
  const tickets = useTickets();
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  if (tickets.isLoading) return <Loading />;
  const current = tickets.data?.find((ticket) => ticket.id === selected);

  return (
    <>
      <PageHeader title="Support" subtitle="Ask the Nurtura team for help. We reply on school days, 8am–6pm." actions={<Button onClick={() => setCreating(true)}><LifeBuoy className="size-4" aria-hidden /> New request</Button>} />
      <ErrorNote error={tickets.error} />
      {current ? (
        <TicketView ticket={current} onBack={() => setSelected(null)} />
      ) : (
        <Card>
          {(tickets.data ?? []).length === 0 ? <EmptyState title="No support requests" /> : (
            <ul className="divide-y divide-line">
              {tickets.data!.map((ticket) => (
                <li key={ticket.id}>
                  <button onClick={() => setSelected(ticket.id)} className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left hover:bg-canvas">
                    <span className="min-w-0">
                      <span className="block font-medium">{ticket.title}</span>
                      <span className="text-xs text-muted"><span className="font-mono">{ticket.reference}</span> · {CATEGORY[ticket.category]} · opened {formatDate(ticket.createdAt)}</span>
                    </span>
                    <span className="flex gap-2">
                      {ticket.accessRequest?.status === 'pending' && <Badge tone="warn">Access request</Badge>}
                      <Badge tone={STATUS[ticket.status].tone}>{STATUS[ticket.status].label}</Badge>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {creating && <NewTicket onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); setSelected(id); }} />}
    </>
  );
}

function TicketView({ ticket: supportTicket, onBack }: { ticket: SupportTicket; onBack: () => void }) {
  const persona = usePersona();
  const reply = useReplyTicket();
  const decide = useDecideAccess();
  const [draft, setDraft] = useState('');
  const accessRequest = supportTicket.accessRequest;

  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3 border-b border-line px-5 py-4">
        <button onClick={onBack} className="rounded-lg p-1.5 text-muted hover:bg-canvas" aria-label="Back to requests"><ArrowLeft className="size-5" /></button>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{supportTicket.title}</h2>
          <p className="text-sm text-muted"><span className="font-mono">{supportTicket.reference}</span> · {SEVERITY[supportTicket.severity]} · {CATEGORY[supportTicket.category]}</p>
        </div>
        <Badge tone={STATUS[supportTicket.status].tone}>{STATUS[supportTicket.status].label}</Badge>
      </div>

      <ol className="space-y-4 px-5 py-4">
        {supportTicket.messages.map((message) => (
          <li key={message.id} className={clsx('rounded-xl p-4 text-sm', message.from === 'nurtura' ? 'bg-brand-50' : 'bg-canvas')}>
            <p className="text-xs font-semibold">{message.authorName} <span className="font-normal text-muted">· {formatDate(message.at)} {formatTime(message.at)}</span></p>
            <p className="mt-1 whitespace-pre-line">{message.body}</p>
          </li>
        ))}
      </ol>
      {accessRequest && (
        <div className={clsx('mx-5 mb-4 rounded-xl border p-4 text-sm', accessRequest.status === 'pending' ? 'border-amber-200 bg-amber-50' : 'border-line bg-canvas')}>
          <p className="flex items-center gap-2 font-semibold"><ShieldQuestion className="size-4" aria-hidden /> Nurtura support asks for temporary access</p>
          <p className="mt-1">{accessRequest.reason}. Scope: {accessRequest.scope}, for {accessRequest.hours} hours. Every action is recorded in your audit log.</p>
          {accessRequest.status === 'pending' ? (
            can(persona, 'support.access.approve') ? (
              <div className="mt-3 flex gap-2">
                <Button busy={decide.isPending} onClick={() => decide.mutate({ ticketId: supportTicket.id, approve: true, actorId: persona.staffId ?? persona.id })}>Approve {accessRequest.hours}-hour access</Button>
                <Button variant="secondary" busy={decide.isPending} onClick={() => decide.mutate({ ticketId: supportTicket.id, approve: false, actorId: persona.staffId ?? persona.id })}>Decline</Button>
              </div>
            ) : (
              <p className="mt-2 text-xs text-muted">Waiting for the proprietor or principal to decide.</p>
            )
          ) : (
            <p className="mt-2"><Badge tone={accessRequest.status === 'approved' ? 'ok' : 'neutral'}>{accessRequest.status === 'approved' ? `Approved until ${formatTime(accessRequest.expiresAt!)} today` : 'Declined'}</Badge></p>
          )}
          <ErrorNote error={decide.error} />
        </div>
      )}

      <form className="flex gap-2 border-t border-line p-4" onSubmit={(event) => { event.preventDefault(); reply.mutate({ ticketId: supportTicket.id, author: { name: persona.fullName }, body: draft }, { onSuccess: () => setDraft('') }); }}>
        <label className="sr-only" htmlFor="ticket-reply">Reply</label>
        <Textarea id="ticket-reply" rows={2} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Add more detail or reply to support…" className="flex-1" />
        <Button type="submit" disabled={!draft.trim()} busy={reply.isPending} className="self-end">Send</Button>
      </form>
      <ErrorNote error={reply.error} />
    </Card>
  );
}

function NewTicket({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const persona = usePersona();
  const create = useCreateTicket();
  const [category, setCategory] = useState<SupportTicket['category']>('technical');
  const [severity, setSeverity] = useState<SupportTicket['severity']>('normal');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  return (
    <Modal open size="lg" title="New support request" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={create.isPending} onClick={() => create.mutate({ input: { category, severity, title, description }, author: { id: persona.staffId ?? persona.id, name: persona.fullName } }, { onSuccess: (ticket) => onCreated(ticket.id) })}>Send request</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What is it about?">{(id) => <Select id={id} value={category} onValueChange={(value) => setCategory(value as SupportTicket['category'])} options={(Object.keys(CATEGORY) as SupportTicket['category'][]).map((categoryKey) => ({ value: categoryKey, label: CATEGORY[categoryKey] }))} />}</Field>
        <Field label="How urgent?">{(id) => <Select id={id} value={severity} onValueChange={(value) => setSeverity(value as SupportTicket['severity'])} options={(Object.keys(SEVERITY) as SupportTicket['severity'][]).map((severityKey) => ({ value: severityKey, label: SEVERITY[severityKey] }))} />}</Field>
      </div>
      <Field label="Title">{(id) => <Input id={id} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Report cards not generating for SSS 2A" />}</Field>
      <Field label="What happened?" hint="Include the class, the screen and what you expected. Please don't include passwords.">{(id) => <Textarea id={id} rows={5} value={description} onChange={(event) => setDescription(event.target.value)} />}</Field>
      <ErrorNote error={create.error} />
    </Modal>
  );
}
