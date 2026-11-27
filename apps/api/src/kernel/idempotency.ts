import { createHash } from 'node:crypto';
import { and, eq, lt } from 'drizzle-orm';
import { idempotencyKey } from '../db/schema';
import type { Database } from './db';
import { AppError } from './errors';

export interface StoredResponse<T> {
  status: number;
  body: T;
}

/**
 * Runs `fn` at most once per (scope, Idempotency-Key). A replay with the same body returns the stored
 * response; the same key with a different body is rejected (blueprint doc 06 §2).
 */
export async function withIdempotency<T>(
  db: Database,
  scope: string,
  key: string | undefined,
  requestBody: unknown,
  fn: () => Promise<StoredResponse<T>>,
): Promise<StoredResponse<T>> {
  if (!key || key.length < 8 || key.length > 200) {
    throw new AppError(400, 'idempotency.key_required', 'An Idempotency-Key header (8–200 characters) is required');
  }
  const requestHash = createHash('sha256').update(JSON.stringify(requestBody ?? null)).digest('hex');
  const where = and(eq(idempotencyKey.scope, scope), eq(idempotencyKey.key, key));

  const claimed = await db.global(async (tx) => {
    await tx.delete(idempotencyKey).where(and(where, lt(idempotencyKey.expiresAt, new Date())));
    return tx
      .insert(idempotencyKey)
      .values({ scope, key, requestHash, expiresAt: new Date(Date.now() + 24 * 3600_000) })
      .onConflictDoNothing()
      .returning({ key: idempotencyKey.key });
  });

  if (claimed.length === 0) {
    const [existing] = await db.global((tx) => tx.select().from(idempotencyKey).where(where));
    if (!existing) throw new AppError(409, 'idempotency.conflict', 'Please retry the request');
    if (existing.requestHash !== requestHash) {
      throw new AppError(422, 'idempotency.key_reused', 'This Idempotency-Key was used with a different request');
    }
    if (existing.responseStatus == null) {
      throw new AppError(409, 'idempotency.in_progress', 'The original request is still being processed');
    }
    return { status: existing.responseStatus, body: existing.responseBody as T };
  }

  try {
    const result = await fn();
    await db.global((tx) =>
      tx.update(idempotencyKey).set({ responseStatus: result.status, responseBody: result.body }).where(where),
    );
    return result;
  } catch (error) {
    // Release the key so a corrected retry can proceed; the failed attempt committed nothing.
    await db.global((tx) => tx.delete(idempotencyKey).where(where));
    throw error;
  }
}
