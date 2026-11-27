# 04 — Multi-Tenant and Multi-Campus Data Architecture

## 1. TD-04: Tenancy model

**Recommend:** a shared database and shared schema, with `tenant_id`
on every tenant-owned row, PostgreSQL Row-Level Security (RLS) that
fails closed, and tenant context set per transaction.

| Option | Isolation | Cost and operations at 5,000 tenants | Cross-tenant features (parent in two schools, platform reporting) | Verdict |
|---|---|---|---|---|
| Database per tenant | Strongest | 5,000 databases to migrate, back up and pool. Prohibitive. | Hard | Rejected |
| Schema per tenant | Strong | Catalog bloat; migrations ×5,000 | Hard | Rejected |
| **Shared schema + RLS** | Strong when RLS fails closed and is tested | One migration, one pool | Natural | **Chosen** |

**Trade-offs:**

-   A missing policy or a bug in setting the context is a serious risk.
    It is mitigated by CI checks that every tenant table has RLS, by
    cross-tenant test suites, and by a non-bypass database role.
-   Large tenants share resources with small ones, so per-tenant
    fairness is needed (§7).
-   A future "dedicated database" option for a very large customer is
    possible: the same schema, deployed as a separate cell.

## 2. Database roles

| Role | Used by | RLS | Privileges |
|---|---|---|---|
| `nurtura_owner` | Migrations only (CI/CD) | Owner | DDL. Never used by running services. |
| `nurtura_app` | `api` and `worker` | **Enforced** (`NOBYPASSRLS`, never a table owner, so RLS always applies to it) | DML on its schemas; no UPDATE/DELETE on append-only tables |
| `nurtura_platform` | Platform console backend paths | Enforced through a separate policy that requires an active `support_access_grant` or a platform-only table | Narrow. Every session is audited. |
| `nurtura_reporting` | Read replica for analytics jobs | Enforced | SELECT on `reporting_v1_*` views only |
| `nurtura_breakglass` | Emergency only | Bypass | Disabled by default. Enabling it requires two people and raises an alert. Every use is reviewed. |

## 3. How tenant context reaches the database

```ts
// Kernel: the only way module code gets a tenant-scoped transaction
await db.inTenant(ctx.tenantId, async (tx) => {
  // executes: BEGIN; SELECT set_config('app.tenant_id', $1, true); ...
  return useCase.execute(tx, input);
});
```

-   `set_config(..., true)` is transaction-local, so it is safe with
    connection pooling (RDS Proxy or PgBouncer in transaction mode).
-   Repositories accept only a tenant-scoped transaction type
    (`TenantTx`). The type system makes calling tenant tables outside
    `inTenant` a compile error.
-   Queries also include `WHERE tenant_id = $tenant` explicitly. RLS is
    the backstop, not the primary filter: explicit predicates keep query
    plans efficient and make intent visible.

**Policy template** (generated for every tenant-owned table; CI fails if
any is missing):

```sql
ALTER TABLE people.student ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON people.student
  USING      (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
```

If no tenant is set, the setting is NULL and the comparison returns no
rows. **Forgetting the context fails closed.**

RLS is enabled but deliberately **not forced**. The owner role
(migrations only) bypasses it, so a few narrow `SECURITY DEFINER`
lookups owned by the owner can answer questions that come before any
tenant context exists. Examples: "which schools does this user belong
to?" and "which school does this invitation token belong to?". These
functions:

-   have a fixed `search_path`
-   return only the minimum columns
-   are executable only by `nurtura_app`

`nurtura_app` never owns a table, so RLS always applies to it.

**Tables without `tenant_id`:**

| Kind | Examples | Protection |
|---|---|---|
| Global identity | `identity.*` | Reached only through the Identity module. Never returned in bulk. Lookups by exact verified value. |
| Platform catalogue (shared reference data) | Exam boards, content packs, JAMB course requirements, published opportunities, Nigerian states and LGAs | Read-only to `nurtura_app` (SELECT grant only); written by platform roles |

## 4. Tenant resolution

-   The **school is in the URL path**: `/v1/schools/{schoolId}/...`
    (reasons in [06](06-api-architecture.md)).
-   The context middleware loads the principal's **active membership**
    for that school (cached in Valkey for 60 seconds, invalidated by
    membership and role events). If there is none, it returns 404.
-   **Cross-school views** (a parent with children in two schools, or a
    teacher who is also a parent elsewhere) use `/v1/me/...` endpoints.
    The handler iterates the user's memberships and opens one
    `inTenant` transaction per school, so no query ever spans tenants.
-   **Jobs** carry `tenant_id` in their payload. The job runner wraps
    every handler in `inTenant` and re-checks that the tenant is not
    `closed`.
-   **Caches** always include the tenant in the key:
    `t:{tenantId}:...`.
-   **Object storage keys** are tenant-prefixed:
    `tenants/{tenantId}/{module}/{fileId}`. Signed URLs are issued only
    after authorisation and last 5 minutes or less.
-   **Logs and traces** carry `tenant_id` as an opaque identifier for
    debugging and per-tenant SLO tracking.

## 5. Campus architecture

### 5.1 Principles

-   **The tenant is the hard isolation boundary** (RLS). **The campus
    is a permission boundary inside a trusted tenant**, enforced by the
    authorisation layer.
-   Every tenant has at least one campus, created automatically. A
    single-campus school never sees campus selectors.
-   A table is either school-wide or campus-scoped. Campus-scoped
    tables carry `campus_id NOT NULL` and a composite foreign key
    `(tenant_id, campus_id)`.

### 5.2 Classification

| School-wide (no `campus_id`) | Campus-scoped (`campus_id NOT NULL`) | Explicit scope (school-wide *or* campus) |
|---|---|---|
| tenant, campus, membership, role assignment (scope column), student identity, guardian, student–guardian links, staff identity, academic session/term, subject catalogue, fee category, consent records, subscription | section, level, class group, subject offering, teacher assignment, enrolment, attendance, assignments, scores, result batches, report cards, invoices and payments, journal entries, boarding, exam sittings, support tickets (optional campus) | grading scheme, assessment components, fee schedules, bank accounts, announcements (audience rows), settings overrides |

**Why a student is school-wide, not campus-scoped:** a student's
identity and history must survive a campus transfer. The current campus
is derived from the active enrolment. All campus-scoped facts about the
student (attendance, scores, invoices) carry the campus where they
happened, so history stays correct after a transfer.

### 5.3 Enforcing campus scope

The authorisation layer turns a principal's grants into a **scope
predicate** that repositories apply:

```ts
const scope = await authz.scopeFor(principal, 'attendance.view');
// → { kind: 'all' }                                     proprietor (tenant-scoped role)
// → { kind: 'campuses', campusIds: [...] }              campus principal
// → { kind: 'classGroups', classGroupIds: [...] }       teacher (from teacher_assignment)
// → { kind: 'students', studentIds: [...] }             parent (from student_guardian)
// → { kind: 'none' }
repo.listAttendance(tx, filters, scope);   // repository translates scope to SQL
```

-   Single-resource access (`GET /students/{id}`) loads the resource's
    campus and relationships, then calls
    `authz.check(principal, permission, resourceRef)`.
-   "All campuses" aggregates include only campuses within the
    principal's scope. A partial view is labelled as partial.
-   Campus-level RLS is **not** used initially: role-scope logic in SQL
    policies is hard to test and slows every query. It can be added for
    a specific table if a school requires it (open decision OD-04).

### 5.4 Settings resolution

Settings such as attendance statuses, grading scheme, notification
policy and branding resolve as: **campus override → school default →
platform default.** One resolver in Tenancy implements this (DRY).
Overrides are explicit rows, never copied values, so changing a school
default updates every campus that has no override.

### 5.5 Campus lifecycle

| Action | Rule |
|---|---|
| Create | Self-service by a proprietor or administrator with `campus.manage` at school scope |
| Rename or edit | Display-only fields. History is unaffected because records reference `campus_id`. |
| Deactivate | Allowed. Requires no active enrolments. Historical data stays readable. |
| Delete | Not allowed once any campus-scoped data exists |
| Merge or split | Later. A data migration job with audit, by Nurtura support. |

### 5.6 Student transfer between campuses

1.  End the active enrolment (`status = 'transferred'`, `ends_on`).
2.  Create a new enrolment in a class group on the destination campus.
3.  Emit the `people.student_transferred` event. Fees may raise an
    adjustment depending on school policy, and Billing counts follow
    the snapshot rules.

All in one transaction, audited.

## 6. Tenant lifecycle

```mermaid
stateDiagram-v2
  [*] --> onboarding
  onboarding --> active: configuration complete
  active --> offboarding: school cancels or is terminated
  offboarding --> active: reinstated
  offboarding --> closed: retention period ends, export offered
  closed --> [*]: data deleted per agreement (deletion certificate)
```

-   Tenant lifecycle is **separate** from subscription status. An
    overdue subscription restricts activities through the capability
    gate. It never changes tenant status and never blocks data access
    or export (PRD §4.16).
-   **Offboarding:**
    -   Full export: CSV/JSON per module, report-card PDFs and files.
    -   The retention period is open decision OD-11.
    -   Deletion runs as a job that removes tenant rows module by
        module and object-storage prefixes, then records a deletion
        certificate.
-   **Demo tenants** (`is_demo = true`): resettable from a seed
    snapshot; outbound providers are replaced by simulators; excluded
    from billing and platform analytics.

## 7. Noisy neighbours and fairness

| Resource | Control |
|---|---|
| API | Rate limits per user, per tenant and per IP (Valkey token buckets); stricter limits on authentication endpoints |
| Jobs | Per-tenant job queues and keys in Graphile Worker, with per-tenant concurrency caps, so one school's bulk import or broadcast cannot starve others |
| Notifications | Per-tenant send-rate caps per channel; emergency and OTP lanes are exempt |
| Database | Statement timeouts per role; pagination limits; heavy reports on the replica |
| Storage | Per-tenant quotas (configurable per plan) |

## 8. Scaling path

1.  **Now:** one primary, one replica, partitioned high-volume tables.
2.  **Growth:** more replicas for reads and reporting; materialised
    read models; archive old partitions to cheaper storage.
3.  **Regional cells (multi-country or data residency):** a complete
    Nurtura stack per region; `tenant.data_region` routes each tenant
    to its cell; a thin global directory maps school and user to cell.
    -   Open question: whether **identity** stays global (one login
        across countries) or regional (simpler residency). Recorded as
        OD-07.
    -   The schema needs no change for cells, because every row already
        carries `tenant_id`.

## 9. Isolation verification (summary)

See [10](10-testing-strategy.md) for detail.

-   CI introspection test: every table with a `tenant_id` column has RLS
    enabled, plus the standard policy, and `nurtura_app` owns no table and lacks `BYPASSRLS`.
-   Generated API tests: for every endpoint, a user of tenant A
    requesting tenant B's resource IDs gets 404, and lists never
    include B's rows.
-   Job tests: a job enqueued for A cannot read B's data even if the
    payload contains B's IDs.
-   Campus tests: a campus-scoped principal cannot read or write other
    campuses through any endpoint or export.
