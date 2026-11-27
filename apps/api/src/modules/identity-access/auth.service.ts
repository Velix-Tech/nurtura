import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { appUser, authIdentity, passwordCredential } from '../../db/schema';
import { audit } from '../../kernel/audit';
import { DATABASE, Database } from '../../kernel/db';
import { AppError, notFound } from '../../kernel/errors';
import { verifyPassword } from './crypto';
import type { RequestMeta } from './request';
import { SessionService } from './session.service';

const invalidCredentials = () =>
  new AppError(401, 'auth.invalid_credentials', 'The email or password is incorrect');

@Injectable()
export class AuthService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  /**
   * Email + password sign-in. Uniform failure for unknown email and wrong password (no enumeration).
   * shortcut: no rate limiting or lockout yet; added with phone/Google sign-in in M2 (blueprint doc 05 §4.5).
   */
  async signIn(email: string, password: string, meta: RequestMeta): Promise<string> {
    const [row] = await this.database.global((tx) =>
      tx
        .select({ userId: appUser.id, status: appUser.status, hash: passwordCredential.hash })
        .from(authIdentity)
        .innerJoin(appUser, eq(appUser.id, authIdentity.userId))
        .leftJoin(passwordCredential, eq(passwordCredential.userId, appUser.id))
        .where(
          and(eq(authIdentity.kind, 'email'), eq(authIdentity.valueNormalized, email), isNotNull(authIdentity.verifiedAt)),
        ),
    );
    const ok = await verifyPassword(row?.hash ?? undefined, password);

    return this.database.global(async (tx) => {
      if (!row || !ok || row.status !== 'active') {
        await audit(tx, {
          tenantId: null,
          actorType: row ? 'user' : 'anonymous',
          actorId: row?.userId ?? null,
          action: 'auth.sign_in_failed',
          requestId: meta.requestId,
          ip: meta.ip,
        });
        throw invalidCredentials();
      }
      const token = await this.sessions.create(tx, row.userId, meta);
      await audit(tx, {
        tenantId: null,
        actorType: 'user',
        actorId: row.userId,
        action: 'auth.signed_in',
        requestId: meta.requestId,
        ip: meta.ip,
      });
      return token;
    });
  }

  async me(userId: string) {
    return this.database.global(async (tx) => {
      const [user] = await tx.select({ id: appUser.id, fullName: appUser.fullName }).from(appUser).where(eq(appUser.id, userId));
      if (!user) throw notFound();
      // Cross-tenant membership list through the narrow SECURITY DEFINER lookup (blueprint doc 04 §3).
      const schools = await tx.execute<{ tenant_id: string; tenant_name: string; tenant_slug: string }>(
        sql`select tenant_id, tenant_name, tenant_slug from access.memberships_for_user(${userId})`,
      );
      return {
        user,
        schools: schools.rows.map((s) => ({ id: s.tenant_id, name: s.tenant_name, slug: s.tenant_slug })),
      };
    });
  }
}
