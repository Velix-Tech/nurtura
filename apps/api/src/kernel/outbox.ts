import { outbox } from '../db/schema';
import type { AnyTx } from './db';
import { uuidv7 } from './ids';

/** Domain events written in the same transaction as the change (transactional outbox, blueprint TD-11). */
export interface DomainEvents {
  'tenancy.tenant_created': { tenantId: string; campusId: string };
  'access.invitation_accepted': { tenantId: string; userId: string; invitationId: string };
}
export type EventType = keyof DomainEvents;

export async function publish<E extends EventType>(
  tx: AnyTx,
  tenantId: string | null,
  type: E,
  payload: DomainEvents[E],
): Promise<void> {
  await tx.insert(outbox).values({ id: uuidv7(), tenantId, eventType: type, payload, occurredAt: new Date() });
}
