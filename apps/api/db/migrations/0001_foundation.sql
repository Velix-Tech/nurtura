-- M1 foundation: kernel, tenancy, identity (minimal), access (membership, invitation), audit.
-- Design: docs/blueprint/03-database-design.md and 04-tenancy-and-campus.md.
-- Runs as nurtura_owner. The application connects as nurtura_app (no BYPASSRLS, not an owner).

CREATE SCHEMA IF NOT EXISTS kernel;
CREATE SCHEMA IF NOT EXISTS tenancy;
CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS access;
CREATE SCHEMA IF NOT EXISTS audit;

-- Shared helpers -------------------------------------------------------------

-- Current tenant from the transaction-local setting; NULL when unset, so RLS fails closed.
CREATE FUNCTION kernel.current_tenant() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;

CREATE FUNCTION kernel.forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END $$;

-- Tenancy -------------------------------------------------------------------

CREATE TABLE tenancy.tenant (
  id            uuid PRIMARY KEY,
  name          text NOT NULL,
  slug          text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  short_code    text NOT NULL UNIQUE CHECK (short_code ~ '^[A-Z0-9]{2,6}$'),
  country_code  char(2) NOT NULL DEFAULT 'NG',
  currency      char(3) NOT NULL DEFAULT 'NGN',
  timezone      text    NOT NULL DEFAULT 'Africa/Lagos',
  locale        text    NOT NULL DEFAULT 'en-NG',
  data_region   text    NOT NULL DEFAULT 'primary',
  status        text    NOT NULL DEFAULT 'onboarding' CHECK (status IN ('onboarding','active','offboarding','closed')),
  is_demo       boolean NOT NULL DEFAULT false,
  settings      jsonb   NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenancy.campus (
  id         uuid PRIMARY KEY,
  tenant_id  uuid NOT NULL REFERENCES tenancy.tenant(id),
  code       text NOT NULL,
  name       text NOT NULL,
  address    jsonb NOT NULL DEFAULT '{}',
  status     text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code)
);

-- Identity (global, not tenant-owned; reached only through the identity module) ----

CREATE TABLE identity.app_user (
  id           uuid PRIMARY KEY,
  full_name    text NOT NULL,
  account_kind text NOT NULL DEFAULT 'adult' CHECK (account_kind IN ('adult','student_adult')),
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active','locked','suspended','closed')),
  mfa_required boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE identity.auth_identity (
  id                  uuid PRIMARY KEY,
  user_id             uuid NOT NULL REFERENCES identity.app_user(id),
  kind                text NOT NULL CHECK (kind IN ('email','phone','google')),
  value_normalized    text NOT NULL,
  email_from_provider text,
  verified_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX auth_identity_verified_uq
  ON identity.auth_identity (kind, value_normalized) WHERE verified_at IS NOT NULL;
CREATE INDEX auth_identity_user_idx ON identity.auth_identity (user_id);

CREATE TABLE identity.password_credential (
  user_id    uuid PRIMARY KEY REFERENCES identity.app_user(id),
  hash       text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE identity.session (
  id              uuid PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES identity.app_user(id),
  token_hash      bytea NOT NULL UNIQUE,
  client_type     text NOT NULL CHECK (client_type IN ('web','mobile','cbt')),
  ip_created      inet,
  user_agent      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL,
  revoked_at      timestamptz,
  mfa_verified_at timestamptz
);
CREATE INDEX session_user_idx ON identity.session (user_id);

CREATE TABLE identity.policy_acceptance (
  id             uuid PRIMARY KEY,
  user_id        uuid NOT NULL REFERENCES identity.app_user(id),
  policy_kind    text NOT NULL CHECK (policy_kind IN ('terms','privacy','age_declaration_18_plus')),
  policy_version text NOT NULL,
  jurisdiction   char(2) NOT NULL DEFAULT 'NG',
  accepted_at    timestamptz NOT NULL DEFAULT now(),
  channel        text NOT NULL,
  ip             inet
);

-- Access ---------------------------------------------------------------------

CREATE TABLE access.membership (
  id         uuid PRIMARY KEY,
  tenant_id  uuid NOT NULL REFERENCES tenancy.tenant(id),
  user_id    uuid NOT NULL REFERENCES identity.app_user(id),
  status     text NOT NULL DEFAULT 'active' CHECK (status IN ('invited','active','suspended','ended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, user_id)
);

CREATE TABLE access.invitation (
  id               uuid PRIMARY KEY,
  tenant_id        uuid NOT NULL REFERENCES tenancy.tenant(id),
  purpose          text NOT NULL CHECK (purpose IN ('staff','guardian')),
  target_kind      text NOT NULL CHECK (target_kind IN ('email','phone')),
  target_value     text NOT NULL,
  full_name        text,
  proposed_roles   jsonb NOT NULL DEFAULT '[]',
  token_hash       bytea NOT NULL UNIQUE,
  expires_at       timestamptz NOT NULL,
  accepted_at      timestamptz,
  accepted_user_id uuid REFERENCES identity.app_user(id),
  revoked_at       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

-- Audit (append-only, partitioned monthly) ----------------------------------

CREATE TABLE audit.audit_event (
  id          uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  tenant_id   uuid,                 -- NULL for platform/global events (e.g. sign-in)
  campus_id   uuid,
  actor_type  text NOT NULL CHECK (actor_type IN ('user','platform_user','system','job','anonymous')),
  actor_id    uuid,
  action      text NOT NULL,
  entity_type text,
  entity_id   uuid,
  request_id  text,
  reason      text,
  changes     jsonb,
  ip          inet,
  PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);
-- shortcut: one DEFAULT partition; add monthly partitions with pg_partman (or a maintenance job) before pilot volumes.
CREATE TABLE audit.audit_event_default PARTITION OF audit.audit_event DEFAULT;
CREATE INDEX audit_event_tenant_idx ON audit.audit_event (tenant_id, occurred_at);
CREATE TRIGGER audit_event_immutable BEFORE UPDATE OR DELETE ON audit.audit_event
  FOR EACH ROW EXECUTE FUNCTION kernel.forbid_mutation();

-- Kernel: outbox and idempotency ----------------------------------------------

-- Not row-level secured: the relay must read across tenants. Payloads carry IDs only, never personal data.
CREATE TABLE kernel.outbox (
  id            uuid PRIMARY KEY,
  tenant_id     uuid,
  event_type    text NOT NULL,
  payload       jsonb NOT NULL,
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz
);
CREATE INDEX outbox_pending_idx ON kernel.outbox (occurred_at) WHERE dispatched_at IS NULL;

-- Keyed by scope (principal) + key; never readable across scopes by construction.
CREATE TABLE kernel.idempotency_key (
  scope           text NOT NULL,
  key             text NOT NULL,
  request_hash    text NOT NULL,
  response_status int,
  response_body   jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  PRIMARY KEY (scope, key)
);

-- Row-level security ----------------------------------------------------------
-- Not FORCEd: the owner (migrations, and the SECURITY DEFINER lookups below) bypasses RLS by design.
-- nurtura_app is never an owner and has NOBYPASSRLS, so every application query is tenant-filtered.

ALTER TABLE tenancy.tenant ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenancy.tenant
  USING (id = kernel.current_tenant()) WITH CHECK (id = kernel.current_tenant());

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tenancy.campus','access.membership','access.invitation'] LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %s USING (tenant_id = kernel.current_tenant()) WITH CHECK (tenant_id = kernel.current_tenant())', t);
  END LOOP;
END $$;

ALTER TABLE audit.audit_event ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON audit.audit_event FOR SELECT USING (tenant_id = kernel.current_tenant());
CREATE POLICY tenant_write ON audit.audit_event FOR INSERT
  WITH CHECK (tenant_id IS NULL OR tenant_id = kernel.current_tenant());

-- Narrow cross-tenant lookups (SECURITY DEFINER, owner-only bypass, fixed search_path) ----

-- The schools a user belongs to: needed before any tenant context exists (/me, school switcher).
CREATE FUNCTION access.memberships_for_user(p_user_id uuid)
  RETURNS TABLE (tenant_id uuid, tenant_name text, tenant_slug text, membership_status text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT t.id, t.name, t.slug, m.status
      FROM access.membership m JOIN tenancy.tenant t ON t.id = m.tenant_id
     WHERE m.user_id = p_user_id AND m.status = 'active' AND t.status <> 'closed'
     ORDER BY t.name
$$;

-- Resolve an invitation token (by hash) to its tenant: the token is the only thing the invitee holds.
CREATE FUNCTION access.invitation_tenant(p_token_hash bytea)
  RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT tenant_id FROM access.invitation WHERE token_hash = p_token_hash
$$;

-- Grants ------------------------------------------------------------------------

REVOKE ALL ON FUNCTION access.memberships_for_user(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION access.invitation_tenant(bytea) FROM PUBLIC;
GRANT USAGE ON SCHEMA kernel, tenancy, identity, access, audit TO nurtura_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA tenancy, identity, access TO nurtura_app;
GRANT SELECT, INSERT ON audit.audit_event TO nurtura_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON kernel.outbox, kernel.idempotency_key TO nurtura_app;
GRANT EXECUTE ON FUNCTION kernel.current_tenant() TO nurtura_app;
GRANT EXECUTE ON FUNCTION access.memberships_for_user(uuid), access.invitation_tenant(bytea) TO nurtura_app;
