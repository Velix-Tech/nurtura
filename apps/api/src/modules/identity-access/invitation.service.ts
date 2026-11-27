import { Inject, Injectable } from '@nestjs/common';
import { POLICY_VERSIONS, type AcceptInvitationRequest, type InvitationView } from '@nurtura/contracts';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { appUser, authIdentity, invitation, membership, passwordCredential, policyAcceptance, tenant } from '../../db/schema';
import { audit } from '../../kernel/audit';
import { DATABASE, Database, type TenantTx } from '../../kernel/db';
import { AppError, notFound } from '../../kernel/errors';
import { uuidv7 } from '../../kernel/ids';
import { publish } from '../../kernel/outbox';
import { hashPassword, hashToken } from './crypto';
import type { RequestMeta } from './request';
import { SessionService } from './session.service';

type InvitationRow = typeof invitation.$inferSelect;

function statusOf(inv: InvitationRow): InvitationView['status'] {
  if (inv.acceptedAt) return 'accepted';
  if (inv.revokedAt) return 'revoked';
  if (inv.expiresAt.getTime() < Date.now()) return 'expired';
  return 'pending';
}

@Injectable()
export class InvitationService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  /** The token is the invitee's only credential; resolve its school through the narrow lookup, then use RLS. */
  private async tenantFor(tokenHash: Buffer): Promise<string> {
    const result = await this.database.global((tx) =>
      tx.execute<{ tenant_id: string | null }>(sql`select access.invitation_tenant(${tokenHash}) as tenant_id`),
    );
    const tenantId = result.rows[0]?.tenant_id;
    if (!tenantId) throw notFound();
    return tenantId;
  }

  private async load(tx: TenantTx, tokenHash: Buffer, lock = false) {
    const query = tx
      .select({ inv: invitation, schoolName: tenant.name })
      .from(invitation)
      .innerJoin(tenant, eq(tenant.id, invitation.tenantId))
      .where(eq(invitation.tokenHash, tokenHash));
    const [row] = lock ? await query.for('update', { of: invitation }) : await query;
    if (!row) throw notFound();
    return row;
  }

  async view(token: string): Promise<InvitationView> {
    const tokenHash = hashToken(token);
    const tenantId = await this.tenantFor(tokenHash);
    return this.database.inTenant(tenantId, async (tx) => {
      const { inv, schoolName } = await this.load(tx, tokenHash);
      return {
        schoolName,
        email: inv.targetValue,
        fullName: inv.fullName,
        purpose: inv.purpose as InvitationView['purpose'],
        status: statusOf(inv),
      };
    });
  }

  /** Accepts an invitation: creates the adult user, records policy acceptances, membership and a session. */
  async accept(token: string, input: AcceptInvitationRequest, meta: RequestMeta): Promise<string> {
    const tokenHash = hashToken(token);
    const tenantId = await this.tenantFor(tokenHash);

    return this.database.inTenant(tenantId, async (tx) => {
      const { inv } = await this.load(tx, tokenHash, true);
      if (statusOf(inv) !== 'pending') {
        throw new AppError(410, 'invitation.not_pending', 'This invitation is no longer valid', `Status: ${statusOf(inv)}`);
      }
      if (inv.targetKind !== 'email') throw new AppError(422, 'invitation.unsupported', 'Phone invitations arrive in M2');

      const [existing] = await tx
        .select({ id: authIdentity.id })
        .from(authIdentity)
        .where(and(eq(authIdentity.kind, 'email'), eq(authIdentity.valueNormalized, inv.targetValue), isNotNull(authIdentity.verifiedAt)));
      if (existing) {
        // shortcut: existing accounts join a school by signing in first; that flow arrives with M2 linking.
        throw new AppError(409, 'invitation.account_exists', 'An account already exists for this email', 'Sign in, then accept the invitation (available in M2).');
      }

      const userId = uuidv7();
      await tx.insert(appUser).values({ id: userId, fullName: input.fullName, accountKind: 'adult', status: 'active' });
      // The invitation was addressed to this email, so accepting it proves control of the address.
      // shortcut: in M1 the link is handed over by the platform admin; M2 sends it by email.
      await tx.insert(authIdentity).values({
        id: uuidv7(),
        userId,
        kind: 'email',
        valueNormalized: inv.targetValue,
        verifiedAt: new Date(),
      });
      await tx.insert(passwordCredential).values({ userId, hash: await hashPassword(input.password), changedAt: new Date() });
      await tx.insert(policyAcceptance).values(
        (['terms', 'privacy', 'age_declaration_18_plus'] as const).map((kind) => ({
          id: uuidv7(),
          userId,
          policyKind: kind,
          policyVersion: POLICY_VERSIONS[kind],
          channel: 'web',
          ip: meta.ip,
        })),
      );
      await tx.insert(membership).values({ id: uuidv7(), tenantId, userId, status: 'active' });
      const accepted = await tx
        .update(invitation)
        .set({ acceptedAt: new Date(), acceptedUserId: userId })
        .where(and(eq(invitation.id, inv.id), isNull(invitation.acceptedAt)))
        .returning({ id: invitation.id });
      if (accepted.length !== 1) throw new AppError(409, 'invitation.conflict', 'This invitation was just used');

      await audit(tx, {
        tenantId,
        actorType: 'user',
        actorId: userId,
        action: 'access.invitation_accepted',
        entityType: 'invitation',
        entityId: inv.id,
        requestId: meta.requestId,
        ip: meta.ip,
        changes: { purpose: inv.purpose, proposedRoles: inv.proposedRoles },
      });
      await publish(tx, tenantId, 'access.invitation_accepted', { tenantId, userId, invitationId: inv.id });
      return this.sessions.create(tx, userId, meta);
    });
  }
}
