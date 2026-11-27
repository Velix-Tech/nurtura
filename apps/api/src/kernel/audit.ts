import { auditEvent } from '../db/schema';
import type { AnyTx } from './db';
import { uuidv7 } from './ids';

export interface AuditInput {
  tenantId: string | null;
  campusId?: string | null;
  actorType: 'user' | 'platform_user' | 'system' | 'job' | 'anonymous';
  actorId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  requestId?: string;
  reason?: string;
  /** Redacted, structured change record. Never passwords, tokens or full sensitive documents. */
  changes?: Record<string, unknown>;
  ip?: string | null;
}

/** Writes an audit event in the caller's transaction, so the action and its audit commit together. */
export async function audit(tx: AnyTx, e: AuditInput): Promise<void> {
  await tx.insert(auditEvent).values({
    id: uuidv7(),
    occurredAt: new Date(),
    tenantId: e.tenantId,
    campusId: e.campusId ?? null,
    actorType: e.actorType,
    actorId: e.actorId ?? null,
    action: e.action,
    entityType: e.entityType ?? null,
    entityId: e.entityId ?? null,
    requestId: e.requestId ?? null,
    reason: e.reason ?? null,
    changes: e.changes ?? null,
    ip: e.ip ?? null,
  });
}
