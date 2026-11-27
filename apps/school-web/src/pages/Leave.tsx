import { useState } from 'react';
import { DatePicker } from '../components/DatePicker';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Loading, PageHeader, Select, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useCancelLeave, useLeaveRequests, useRequestLeave, useStaff } from '../data/queries';
import type { LeaveRequest } from '../data/types';
import { countSchoolDays, isSchoolDay } from '../domain/calendar';
import { DEMO_TODAY, formatDate, nextSchoolDays } from '../domain/dates';
import { usePersona } from '../session';
import { LEAVE_TYPES } from './Staff';

const TONE: Record<LeaveRequest['status'], Tone> = { pending: 'warn', approved: 'ok', declined: 'bad', cancelled: 'neutral' };

/** Staff request leave; the principal or proprietor approves it (M11). */
export function LeavePage() {
  const persona = usePersona();
  const lookups = useLookups();
  const staffId = persona.staffId ?? '';
  const mine = useLeaveRequests({ staffId });
  const staff = useStaff();
  const request = useRequestLeave();
  const cancel = useCancelLeave();
  const first = nextSchoolDays(DEMO_TODAY, 1)[0]!;
  const [form, setForm] = useState({ type: 'annual' as LeaveRequest['type'], startsOn: first, endsOn: first, reason: '', cover: 'none' });
  if (mine.isLoading || !lookups.ready) return <Loading />;
  const session = lookups.school!.session;
  const days = countSchoolDays(form.startsOn, form.endsOn, (isoDate) => isSchoolDay(session, isoDate));
  const colleagues = (staff.data ?? []).filter((staffMember) => staffMember.id !== staffId && staffMember.role === 'Teacher' && staffMember.campusId === persona.campusId);

  return (
    <>
      <PageHeader title="My leave" subtitle="Request leave and see the decision. Your head teacher or principal approves it." />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="space-y-4 p-5 lg:col-span-2">
          <h2 className="font-semibold">New request</h2>
          <Field label="Type">{(id) => <Select id={id} value={form.type} onValueChange={(value) => setForm((previous) => ({ ...previous, type: value as LeaveRequest['type'] }))} options={(Object.keys(LEAVE_TYPES) as LeaveRequest['type'][]).map((leaveType) => ({ value: leaveType, label: LEAVE_TYPES[leaveType] }))} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First day">{(id) => <DatePicker id={id} value={form.startsOn} onChange={(value) => setForm((previous) => ({ ...previous, startsOn: value, endsOn: value > previous.endsOn ? value : previous.endsOn }))} min={first} />}</Field>
            <Field label="Last day">{(id) => <DatePicker id={id} value={form.endsOn} onChange={(value) => setForm((previous) => ({ ...previous, endsOn: value }))} min={form.startsOn} />}</Field>
          </div>
          <p className="text-sm text-muted">{days} school day{days === 1 ? '' : 's'} (weekends and holidays not counted).</p>
          <Field label="Reason">{(id) => <Textarea id={id} rows={3} value={form.reason} onChange={(event) => setForm((previous) => ({ ...previous, reason: event.target.value }))} />}</Field>
          <Field label="Suggested cover (optional)">{(id) => <Select id={id} value={form.cover} onValueChange={(value) => setForm((previous) => ({ ...previous, cover: value }))} options={[{ value: 'none', label: 'No suggestion' }, ...colleagues.map((colleague) => ({ value: colleague.id, label: colleague.fullName }))]} />}</Field>
          <ErrorNote error={request.error} />
          <Button
            className="w-full"
            busy={request.isPending}
            onClick={() =>
              request.mutate(
                { staffId, type: form.type, startsOn: form.startsOn, endsOn: form.endsOn, reason: form.reason, coverStaffId: form.cover === 'none' ? undefined : form.cover },
                { onSuccess: () => setForm((previous) => ({ ...previous, reason: '' })) },
              )
            }
          >
            Send request
          </Button>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="My requests" />
          {(mine.data ?? []).length === 0 ? <EmptyState title="No leave requests yet" /> : (
            <ul className="divide-y divide-line">
              {mine.data!.map((leaveRequest) => (
                <li key={leaveRequest.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 text-sm">
                  <div>
                    <p className="font-medium">{LEAVE_TYPES[leaveRequest.type]} · {formatDate(leaveRequest.startsOn)} – {formatDate(leaveRequest.endsOn)}</p>
                    <p className="text-muted">{leaveRequest.reason}</p>
                    {leaveRequest.decidedBy && <p className="mt-1 text-xs text-muted">{leaveRequest.status === 'approved' ? 'Approved' : 'Declined'} by {lookups.staffName(leaveRequest.decidedBy)}{leaveRequest.decisionNote ? `: ${leaveRequest.decisionNote}` : ''}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={TONE[leaveRequest.status]}>{leaveRequest.status}</Badge>
                    {leaveRequest.status === 'pending' && <Button variant="ghost" busy={cancel.isPending} onClick={() => cancel.mutate(leaveRequest.id)}>Cancel</Button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
