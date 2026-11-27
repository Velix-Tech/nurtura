// Drizzle table definitions for typed queries. The SQL migrations in db/migrations are authoritative
// (RLS, grants, triggers, partitioning live there); keep this file in step with them.
import { boolean, char, customType, inet, integer, jsonb, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
const ts = (name: string) => timestamp(name, { withTimezone: true });

export const tenancySchema = pgSchema('tenancy');
export const identitySchema = pgSchema('identity');
export const accessSchema = pgSchema('access');
export const auditSchema = pgSchema('audit');
export const kernelSchema = pgSchema('kernel');

export const tenant = tenancySchema.table('tenant', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  shortCode: text('short_code').notNull(),
  countryCode: char('country_code', { length: 2 }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  timezone: text('timezone').notNull(),
  locale: text('locale').notNull(),
  status: text('status').notNull(),
  isDemo: boolean('is_demo').notNull(),
  createdAt: ts('created_at').notNull(),
});

export const campus = tenancySchema.table('campus', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  status: text('status').notNull(),
});

export const appUser = identitySchema.table('app_user', {
  id: uuid('id').primaryKey(),
  fullName: text('full_name').notNull(),
  accountKind: text('account_kind').notNull(),
  status: text('status').notNull(),
});

export const authIdentity = identitySchema.table('auth_identity', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  kind: text('kind').notNull(),
  valueNormalized: text('value_normalized').notNull(),
  verifiedAt: ts('verified_at'),
});

export const passwordCredential = identitySchema.table('password_credential', {
  userId: uuid('user_id').primaryKey(),
  hash: text('hash').notNull(),
  changedAt: ts('changed_at').notNull(),
});

export const session = identitySchema.table('session', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  tokenHash: bytea('token_hash').notNull(),
  clientType: text('client_type').notNull(),
  ipCreated: inet('ip_created'),
  userAgent: text('user_agent'),
  lastSeenAt: ts('last_seen_at').notNull(),
  expiresAt: ts('expires_at').notNull(),
  revokedAt: ts('revoked_at'),
});

export const policyAcceptance = identitySchema.table('policy_acceptance', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  policyKind: text('policy_kind').notNull(),
  policyVersion: text('policy_version').notNull(),
  channel: text('channel').notNull(),
  ip: inet('ip'),
});

export const membership = accessSchema.table('membership', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  status: text('status').notNull(),
});

export const invitation = accessSchema.table('invitation', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  purpose: text('purpose').notNull(),
  targetKind: text('target_kind').notNull(),
  targetValue: text('target_value').notNull(),
  fullName: text('full_name'),
  proposedRoles: jsonb('proposed_roles').notNull(),
  tokenHash: bytea('token_hash').notNull(),
  expiresAt: ts('expires_at').notNull(),
  acceptedAt: ts('accepted_at'),
  acceptedUserId: uuid('accepted_user_id'),
  revokedAt: ts('revoked_at'),
});

export const auditEvent = auditSchema.table('audit_event', {
  id: uuid('id').notNull(),
  occurredAt: ts('occurred_at').notNull(),
  tenantId: uuid('tenant_id'),
  campusId: uuid('campus_id'),
  actorType: text('actor_type').notNull(),
  actorId: uuid('actor_id'),
  action: text('action').notNull(),
  entityType: text('entity_type'),
  entityId: uuid('entity_id'),
  requestId: text('request_id'),
  reason: text('reason'),
  changes: jsonb('changes'),
  ip: inet('ip'),
});

export const outbox = kernelSchema.table('outbox', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id'),
  eventType: text('event_type').notNull(),
  payload: jsonb('payload').notNull(),
  occurredAt: ts('occurred_at').notNull(),
  dispatchedAt: ts('dispatched_at'),
});

export const idempotencyKey = kernelSchema.table('idempotency_key', {
  scope: text('scope').notNull(),
  key: text('key').notNull(),
  requestHash: text('request_hash').notNull(),
  responseStatus: integer('response_status'),
  responseBody: jsonb('response_body'),
  expiresAt: ts('expires_at').notNull(),
});
