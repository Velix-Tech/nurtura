import type { Assignment, AssignmentRecipient, Channel, DeliveryStatus } from '../data/types';

export const CHANNEL_LABEL: Record<Channel, string> = {
  in_app: 'In-app',
  push: 'Push',
  whatsapp: 'WhatsApp',
  sms: 'SMS',
  email: 'Email',
};

const RANK: Record<DeliveryStatus, number> = { undeliverable: 0, failed: 1, queued: 2, sent: 3, delivered: 4, read: 5 };

/** Best outcome across a recipient's deliveries (in-app copies are excluded: they always exist). */
export function bestDelivery(assignmentRecipient: AssignmentRecipient): DeliveryStatus {
  const external = assignmentRecipient.deliveries.filter((delivery) => delivery.channel !== 'in_app');
  if (external.length === 0) return 'delivered';
  return external.reduce<DeliveryStatus>((best, delivery) => (RANK[delivery.status] > RANK[best] ? delivery.status : best), 'undeliverable');
}

export interface ReachSummary {
  recipients: number;
  /** Provider confirmed delivery (or read). */
  delivered: number;
  /** Accepted by a provider, no delivery report yet. */
  awaitingReport: number;
  queued: number;
  failed: number;
  acknowledged: number;
  submitted: number;
}

/**
 * Keeps sent, delivered, acknowledged and submitted distinct (PRD §4.6): a delivery report is not an
 * acknowledgement, and an acknowledgement is not a submission.
 */
export function reachSummary(assignment: Assignment): ReachSummary {
  const summary: ReachSummary = { recipients: assignment.recipients.length, delivered: 0, awaitingReport: 0, queued: 0, failed: 0, acknowledged: 0, submitted: 0 };
  for (const recipient of assignment.recipients) {
    const best = bestDelivery(recipient);
    if (best === 'delivered' || best === 'read') summary.delivered += 1;
    else if (best === 'sent') summary.awaitingReport += 1;
    else if (best === 'queued') summary.queued += 1;
    else summary.failed += 1;
    if (recipient.acknowledgedAt) summary.acknowledged += 1;
    if (recipient.submission === 'submitted' || recipient.submission === 'late') summary.submitted += 1;
  }
  return summary;
}

/** The parent message preview (PRD §4.6 example), kept short enough for one SMS segment where possible. */
export function parentMessage(input: { subject: string; title: string; materials: string; dueLabel: string; schoolName: string }): string {
  const what = input.materials.trim() ? ` Please assist them with ${input.materials.trim()}.` : '';
  return `${input.schoolName}: Your child has been given a ${input.subject} assignment: ${input.title.trim()}.${what} Submission date: ${input.dueLabel}.`;
}

export const smsSegments = (text: string): number => (text.length <= 160 ? 1 : Math.ceil(text.length / 153));
