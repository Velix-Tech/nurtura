import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { FastifyReply } from 'fastify';
import { CONFIG, type Config } from '../../config';
import { appUser, session } from '../../db/schema';
import { type AnyTx, DATABASE, Database } from '../../kernel/db';
import { uuidv7 } from '../../kernel/ids';
import { hashToken, newToken } from './crypto';
import type { Principal, RequestMeta } from './request';

/** Opaque server-side sessions (blueprint doc 05 §4): instant revocation, no token claims to go stale. */
@Injectable()
export class SessionService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  get cookieName(): string {
    // __Host- requires HTTPS; plain name only for local HTTP development.
    return this.config.COOKIE_SECURE ? '__Host-nurtura_session' : 'nurtura_session';
  }

  async create(tx: AnyTx, userId: string, meta: RequestMeta): Promise<string> {
    const { token, hash } = newToken();
    await tx.insert(session).values({
      id: uuidv7(),
      userId,
      tokenHash: hash,
      clientType: 'web',
      ipCreated: meta.ip,
      userAgent: meta.userAgent,
      lastSeenAt: new Date(),
      expiresAt: new Date(Date.now() + this.config.SESSION_TTL_HOURS * 3600_000),
    });
    return token;
  }

  async resolve(token: string): Promise<Principal | null> {
    return this.database.global(async (tx) => {
      const [row] = await tx
        .select({ id: session.id, userId: session.userId, lastSeenAt: session.lastSeenAt })
        .from(session)
        .innerJoin(appUser, eq(appUser.id, session.userId))
        .where(
          and(
            eq(session.tokenHash, hashToken(token)),
            isNull(session.revokedAt),
            gt(session.expiresAt, new Date()),
            eq(appUser.status, 'active'),
          ),
        );
      if (!row) return null;
      if (Date.now() - row.lastSeenAt.getTime() > 5 * 60_000) {
        await tx.update(session).set({ lastSeenAt: sql`now()` }).where(eq(session.id, row.id));
      }
      return { userId: row.userId, sessionId: row.id };
    });
  }

  async revoke(sessionId: string): Promise<void> {
    await this.database.global((tx) =>
      tx.update(session).set({ revokedAt: sql`now()` }).where(eq(session.id, sessionId)),
    );
  }

  setCookie(reply: FastifyReply, token: string): void {
    void reply.setCookie(this.cookieName, token, {
      httpOnly: true,
      secure: this.config.COOKIE_SECURE,
      sameSite: 'lax',
      path: '/',
      maxAge: this.config.SESSION_TTL_HOURS * 3600,
    });
  }

  clearCookie(reply: FastifyReply): void {
    void reply.clearCookie(this.cookieName, { path: '/' });
  }
}
