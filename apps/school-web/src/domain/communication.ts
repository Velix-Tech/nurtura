import type { CommunicationHours, Conversation } from '../data/types';

// Communication rules for parent–school conversations (PRD §4.8 P1, blueprint 08 "Communication hours").
// Times are Lagos time (WAT, UTC+1, no daylight saving).

export const DEFAULT_COMMUNICATION_HOURS: CommunicationHours = { startsAt: '07:30', endsAt: '16:30', days: [1, 2, 3, 4, 5] };
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const WAT_MS = 60 * 60 * 1000;
const toMinutes = (hoursMinutes: string) => Number(hoursMinutes.slice(0, 2)) * 60 + Number(hoursMinutes.slice(3, 5));
const lagos = (isoDateTime: string) => {
  const date = new Date(Date.parse(isoDateTime) + WAT_MS);
  return { date: date.toISOString().slice(0, 10), day: date.getUTCDay() || 7, minutes: date.getUTCHours() * 60 + date.getUTCMinutes() };
};

/** Whether a moment falls inside the school's communication hours. */
export function withinHours(communicationHours: CommunicationHours, isoDateTime: string): boolean {
  const lagosTime = lagos(isoDateTime);
  return communicationHours.days.includes(lagosTime.day) && lagosTime.minutes >= toMinutes(communicationHours.startsAt) && lagosTime.minutes < toMinutes(communicationHours.endsAt);
}

/**
 * When staff will next see a message sent at `isoDateTime`: the next opening of communication hours.
 * shortcut: ignores public holidays and term breaks; upgrade when the school calendar holds holidays.
 */
export function nextOpening(communicationHours: CommunicationHours, isoDateTime: string): { date: string; time: string; weekday: string } | null {
  if (!communicationHours.days.length) return null;
  const lagosTime = lagos(isoDateTime);
  for (let index = 0; index < 8; index++) {
    const date = new Date(Date.parse(`${lagosTime.date}T00:00:00Z`) + index * 86_400_000).toISOString().slice(0, 10);
    const day = ((lagosTime.day - 1 + index) % 7) + 1;
    if (!communicationHours.days.includes(day)) continue;
    if (index === 0 && lagosTime.minutes >= toMinutes(communicationHours.startsAt)) continue;
    return { date, time: communicationHours.startsAt, weekday: DAY_NAMES[day - 1]! };
  }
  return null;
}

export function validateHours(communicationHours: CommunicationHours): string | null {
  if (!/^\d\d:\d\d$/.test(communicationHours.startsAt) || !/^\d\d:\d\d$/.test(communicationHours.endsAt)) return 'Use times such as 07:30.';
  if (toMinutes(communicationHours.endsAt) <= toMinutes(communicationHours.startsAt)) return 'The closing time must be after the opening time.';
  if (!communicationHours.days.length) return 'Choose at least one day.';
  return null;
}

/** The school owes the parent a reply: the conversation is open and the parent wrote last. */
export const awaitingSchool = (conversation: Conversation): boolean => conversation.status === 'open' && conversation.messages.at(-1)?.authorType === 'guardian';

/** Staff who handle a conversation: the addressee (or whoever took an office message) and anyone it was escalated to. */
export function handlers(conversation: Conversation): string[] {
  const ids = [conversation.ownerId ?? (conversation.to.kind === 'staff' ? conversation.to.staffId : null), conversation.escalation?.toStaffId ?? null];
  return [...new Set(ids.filter((id): id is string => !!id))];
}

/** Minutes from a parent's first message to the school's first reply, or null if not yet answered. */
export function firstResponseMinutes(conversation: Conversation): number | null {
  const first = conversation.messages.find((message) => message.authorType === 'guardian');
  const reply = first && conversation.messages.find((message) => message.authorType === 'staff' && message.sentAt > first.sentAt);
  return first && reply ? Math.round((Date.parse(reply.sentAt) - Date.parse(first.sentAt)) / 60_000) : null;
}
