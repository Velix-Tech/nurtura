# 01 — System Architecture

## 1. Architectural style

### TD-01: Modular monolith

**Recommend:** One backend codebase, deployed as two process types from
the same build:

-   **`api`**: serves HTTP requests and webhooks.
-   **`worker`**: runs background jobs, scheduled tasks and outbox
    relaying.

The code is split into domain modules (see [02](02-backend-modules.md))
with enforced boundaries.

**Why:**

-   Nurtura's hard problems are domain correctness (ledger, attendance
    audit, permissions, consent), not independent scaling.
-   One database transaction can cover a business write and its outbox
    event, which removes a whole class of distributed-consistency bugs.
-   A small team can operate it.
-   Strict module boundaries keep the option to extract a service later.

**Alternatives considered:**

-   **Microservices:** independent deploys, but network calls,
    distributed transactions, duplicated authorisation and heavy
    operations, all before any team or scale needs them.
-   **Serverless functions per endpoint:** cold starts, awkward
    long-running jobs, hard local development, and tenancy context
    repeated in every function.

**Trade-offs:** a bad deploy affects every module (mitigated by tests,
canary deploys and fast rollback). Boundaries rely on discipline plus
lint enforcement rather than network separation.

**Extraction criteria** (none apply today). A module becomes its own
service only when at least one is true:

-   It has a clearly different scaling profile (likely first candidate:
    CBT exam delivery at exam peaks).
-   It needs different availability or isolation (local-network CBT).
-   A separate team owns it.

### TD-02: Language and runtime

**Recommend:** TypeScript everywhere, with Node.js 24 LTS on the
backend and NestJS 11 using the Fastify adapter.

**Why:**

-   One language across web, mobile, marketing and API, so contracts,
    validation schemas and domain types are shared once (DRY).
-   NestJS provides dependency injection and module structure that suit
    a modular monolith.
-   Fastify is faster than Express and has a better plugin model.
-   Hiring for TypeScript in Nigeria is realistic.

**Alternatives considered:**

-   **Go:** excellent performance, but no type sharing with the
    frontends and slower CRUD development.
-   **Django or Rails:** very productive, but two languages across the
    stack.
-   **Plain Fastify without NestJS:** less ceremony, but we would rebuild
    module and dependency-injection conventions ourselves.

**Trade-offs:** NestJS decorators and dependency injection add some
indirection. Rule: use NestJS for wiring only. Business rules live in
plain TypeScript classes and functions that are testable without
NestJS.

## 2. System context

```mermaid
flowchart LR
  subgraph People
    SS[School staff<br/>proprietor, principal, admin,<br/>bursar, teachers, invigilators]
    PG[Parents and guardians]
    OR[Organiser representatives<br/>P2]
    PS[Nurtura platform staff]
    AS[Adult students 18+<br/>own account after activation]
  end
  ST[Students under 18<br/>no access: parents act for them;<br/>supervised exam sittings in school only]

  N((Nurtura))

  SS --> N
  PG --> N
  OR --> N
  PS --> N
  AS --> N
  ST -. supervised CBT device only .-> N

  N --> SMS[SMS providers]
  N --> WA[WhatsApp Business Platform]
  N --> EM[Email provider]
  N --> PU[Push: FCM / APNs via Expo]
  N --> GO[Google Identity / OIDC]
  N --> AI[AI model provider<br/>P2, isolated adapter]
  N --> PAY[Payment provider<br/>subscription only, P1]
  N --> MAP[Geo data: states / LGAs<br/>P2]
```

Nurtura never connects to school bank accounts and never moves school
fee money. Bursars confirm payments by checking their bank
independently.

## 3. Containers

```mermaid
flowchart TB
  subgraph Clients
    MW[Marketing site<br/>Next.js, static/ISR]
    SW[School web app<br/>React + Vite SPA]
    MA[Mobile app<br/>React Native + Expo]
    PC[Platform console<br/>React + Vite SPA]
    CBT[CBT exam client<br/>locked-down web view, P1]
  end

  CDN[CDN + WAF]

  subgraph Backend [Nurtura backend, one codebase]
    API[api process<br/>NestJS/Fastify, stateless, N replicas]
    WK[worker process<br/>jobs, schedules, outbox relay, N replicas]
  end

  subgraph Data
    PG[(PostgreSQL<br/>primary + replica)]
    VK[(Valkey<br/>rate limits, session cache)]
    S3[(Object storage<br/>private buckets)]
    KMS[KMS<br/>envelope keys]
  end

  MW --> CDN
  SW --> CDN
  PC --> CDN
  MA --> CDN
  CBT --> CDN
  CDN --> API
  API --> PG
  API --> VK
  API --> S3
  API --> KMS
  WK --> PG
  WK --> S3
  WK --> KMS
  WK --> EXT[Provider adapters:<br/>SMS, WhatsApp, email,<br/>push, AI, payments, malware scan]
  EXT -->|webhooks| API
```

| Container | Purpose | Notes |
|---|---|---|
| Marketing site | Public information, demo requests | Separate deploy, no access to the school database. Demo requests reach the API through a public endpoint. |
| School web app | All school and parent workflows on desktop and mobile browsers | SPA. Auth via httpOnly cookie. |
| Mobile app | Parent and teacher workflows | Offline queue for attendance drafts; push notifications. |
| Platform console | Nurtura staff operations | Separate origin, separate auth realm (TD-08), network-restricted. |
| CBT exam client (P1) | Supervised exam sittings | Same web codebase, kiosk route, no navigation outside the attempt. |
| `api` | HTTP API and webhooks | Stateless; scales horizontally. |
| `worker` | Jobs, schedules, notifications, imports, PDFs, reconciliation | Scales independently. Separate worker pools per priority lane (see [07](07-async-and-integrations.md)). |
| PostgreSQL | System of record | Managed, Multi-AZ, point-in-time recovery. A read replica serves reporting. |
| Valkey | Rate limiting, session lookup cache | Disposable: losing it degrades speed, not correctness. |
| Object storage | Files, report-card PDFs, exports, audit archives | Private; signed URLs only; Object Lock bucket for audit archive. |

### TD-17: Valkey, used narrowly

**Recommend:** Introduce Valkey in Phase 1, but only for distributed
rate limiting and as a cache of session lookups.

**Why:** with two or more API replicas, rate limits need a shared
counter, and a session check on every request is the hottest read in
the system.

**Alternatives considered:**

-   **Postgres-based rate limiting:** adds write load to the primary on
    every request.
-   **In-memory per replica:** limits become inaccurate as replicas are
    added.

**Trade-off:** one more managed component. It holds no source-of-truth
data, so an outage falls back to Postgres session lookups and
conservative rate limits.

## 4. Request lifecycle

```mermaid
sequenceDiagram
  participant C as Client
  participant G as API gateway layer (Fastify hooks)
  participant A as AuthN
  participant T as Tenant/Campus context
  participant Z as AuthZ policy
  participant U as Use case (module)
  participant D as PostgreSQL

  C->>G: HTTPS request (+ Idempotency-Key for writes)
  G->>G: correlation ID, rate limit, size limits, schema validation
  G->>A: resolve session (Valkey cache, then DB)
  A-->>G: principal (user ID, session ID) or 401
  G->>T: schoolId from path, check membership
  T-->>G: tenant context + principal's scoped grants, or 404
  G->>Z: authorize(permission, resource scope)
  Z-->>G: allow, or 403
  G->>U: execute
  U->>D: BEGIN, SET LOCAL app.tenant_id, queries, outbox insert, COMMIT
  U-->>C: response (problem+json on error)
```

Rules:

-   **Unknown school or no membership returns 404, not 403**, so the
    API does not reveal which schools exist.
-   Tenant context is set inside the database transaction with
    `SET LOCAL`, so it can never leak to another request through a
    pooled connection.
-   Authorisation runs in the application. Row-Level Security in the
    database is defence in depth. Neither replaces the other (see
    [04](04-tenancy-and-campus.md)).

## 5. Frontend architecture

| Surface | Stack | Key decisions |
|---|---|---|
| School web | React 19, Vite, TanStack Router, TanStack Query, React Hook Form + Zod, Tailwind + Radix-based components, TanStack Table | One SPA with role-aware navigation. Server state lives only in TanStack Query. Zustand only for small UI state. |
| Mobile | Expo (current SDK), Expo Router, TanStack Query, expo-secure-store, expo-sqlite | Native screens designed for short tasks. Offline drafts for attendance and assignments with an explicit "pending sync" state. |
| Marketing | Next.js (static export / ISR) | No authenticated pages. |
| Platform console | React + Vite (same component library) | Separate build, origin and auth. |
| Shared | `packages/contracts` (Zod + ts-rest), `packages/api-client`, `packages/design-tokens`, `packages/domain-shared` (pure rules such as grade calculation, money formatting) | Business rules that the client also needs (for previews) are shared, never re-implemented. |

**Alternatives considered:**

-   **Next.js for the school app:** server rendering brings little
    value behind a login and complicates auth and deploys.
-   **Redux:** duplicates what TanStack Query already does for server
    state.
-   **Flutter for mobile:** strong, but loses type and validation
    sharing with the rest of the stack.

**Low-bandwidth design:**

-   Route-level code splitting, a small initial bundle and compressed
    responses.
-   Paginated lists and images served at the size needed.
-   Optimistic UI only where an action is idempotent.
-   Forms save drafts locally.

## 6. Deployment view (summary)

See [11](11-infrastructure-and-delivery.md) for detail.

```mermaid
flowchart LR
  U[Users] --> CF[CloudFront + WAF]
  CF --> S3W[S3: static web apps]
  CF --> ALB[Application Load Balancer]
  subgraph VPC [VPC: private subnets]
    ALB --> ECSAPI[ECS Fargate: api]
    ECSW[ECS Fargate: worker pools]
    ECSAPI --> RDS[(RDS PostgreSQL Multi-AZ)]
    ECSW --> RDS
    ECSAPI --> EC[(ElastiCache Valkey)]
    RDS --> RR[(Read replica)]
  end
  ECSAPI --> S3D[(S3 private data)]
  ECSW --> S3D
  ECSW --> NAT[NAT, egress allowlist] --> PROV[External providers]
```

## 7. Cross-cutting architecture rules

1.  **Core never waits on optional systems.** Attendance, records,
    fees and results must work when SMS, WhatsApp, email, push, AI or
    the payment provider is down. External calls happen only in
    workers, triggered from the outbox, never inside a user's request.
2.  **Every write is idempotent or guarded.** Use `Idempotency-Key` on
    create and confirm actions, and version columns (`If-Match`) on
    edits.
3.  **Every tenant-owned row carries `tenant_id`.** The database
    enforces isolation by Row-Level Security.
4.  **Every sensitive change is audited** in the same transaction as
    the change.
5.  **Time:** store `timestamptz` in UTC. Display in the tenant's
    timezone. School-day dates (attendance, due dates) are stored as
    `date` in the tenant's local calendar.
6.  **Money:** integer minor units (kobo) plus an ISO 4217 currency
    code. Never floating point.
7.  **Internationalisation-ready from day one:** UI strings live in
    message catalogues (English first). Country, currency, timezone and
    locale are tenant settings. Phone numbers are stored in E.164
    format.
8.  **Observability:** OpenTelemetry traces, metrics and structured
    logs carrying request ID, tenant ID (as an opaque identifier) and
    module. Logs never contain names, contact details or tokens.

## 8. Multi-country readiness

| Concern | Built now | Deferred |
|---|---|---|
| Currency | `currency` on all money columns; tenant default currency | Exchange rates (not needed: each tenant bills in one currency) |
| Calendar | Tenant-defined sessions and terms | — |
| Exams | Exam boards are content packs (JAMB, WAEC, NECO as data, not code) | Other countries' boards |
| Regulation | Policy acceptance is versioned and stored per jurisdiction | Per-country legal texts |
| Data residency | `tenant.data_region` column | **Cells:** a full stack per region; open decision OD-07 in [13](13-risks-and-open-decisions.md) |
