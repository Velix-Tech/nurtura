import { addDays } from './dates';

// Subscription lifecycle (PRD §4.16): reminders before the due date, warnings after it, then restriction
// at the end of the grace period. Restriction never touches the school's ownership of its data.

export const GRACE_DAYS = 14;
/** Days relative to the due date when a reminder goes out (negative = before). */
export const REMINDER_DAYS = [-14, -7, -3, -1, 1, 7, 13];

export type SubscriptionStage = 'paid' | 'upcoming' | 'due_soon' | 'overdue' | 'restricted';

const diff = (laterDate: string, earlierDate: string) => Math.round((Date.parse(`${laterDate}T00:00:00Z`) - Date.parse(`${earlierDate}T00:00:00Z`)) / 86_400_000);

export function stageOn(dueOn: string, paid: boolean, today: string): { stage: SubscriptionStage; daysToDue: number; restrictsOn: string } {
  const daysToDue = diff(dueOn, today);
  const restrictsOn = addDays(dueOn, GRACE_DAYS);
  if (paid) return { stage: 'paid', daysToDue, restrictsOn };
  if (today >= restrictsOn) return { stage: 'restricted', daysToDue, restrictsOn };
  if (daysToDue < 0) return { stage: 'overdue', daysToDue, restrictsOn };
  return { stage: daysToDue <= 14 ? 'due_soon' : 'upcoming', daysToDue, restrictsOn };
}

/** Reminders sent up to and including `today`, with the channel used. */
export function remindersUpTo(dueOn: string, today: string) {
  return REMINDER_DAYS.map((offsetDays) => ({ on: addDays(dueOn, offsetDays), days: offsetDays }))
    .filter((reminder) => reminder.on <= today)
    .map((reminder) => ({
      on: reminder.on,
      channel: reminder.days < 0 ? 'Email and in-app notice to the proprietor' : reminder.days < 7 ? 'Email, SMS and in-app warning' : 'Call from a Nurtura account manager',
      message: reminder.days < 0 ? `Subscription due in ${-reminder.days} day${reminder.days === -1 ? '' : 's'}` : `Payment ${reminder.days} day${reminder.days === 1 ? '' : 's'} overdue; some features pause on ${addDays(dueOn, GRACE_DAYS)}`,
    }));
}

/** Paused while restricted. */
export const RESTRICTED = ['Publishing new announcements (except emergencies)', 'Entering new results and publishing report cards', 'Sending assignments', 'Admitting new students', 'Starting new CBT sittings'];
/** Never paused: the school's data and safety come first. */
export const ALWAYS_AVAILABLE = ['Viewing every record the school created', 'Exporting all data', 'Emergency announcements and absence alerts', 'Taking attendance and boarding roll calls', 'Paying the subscription'];
