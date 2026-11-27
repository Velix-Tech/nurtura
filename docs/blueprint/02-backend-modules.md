# 02 — Backend Module Architecture

## 1. Module catalogue

The modules follow the PRD §7.4 list. A few PRD capabilities without a
module of their own are placed in the closest owning module (noted in
the table). Each module owns its tables, which sit in one PostgreSQL
schema per module group (see [03](03-database-design.md) §1).

| # | Module | Owns | Phase | DB schema |
|---|---|---|---|---|
| 0 | **Kernel** (shared infrastructure, not a domain) | DB access and tenant transactions, outbox, job runner, idempotency, error model, IDs, clock, capability gate, import framework | P0 | `kernel` |
| 1 | Identity & Access | Users, sign-in identities, credentials, sessions, verification, invitations, policy acceptance, roles, role assignments, permission evaluation, platform-staff realm | P0 | `identity`, `access` |
| 2 | Tenancy & School Configuration | Tenants, campuses, school settings, branding, attendance status codes, feature flags | P0 | `tenancy` |
| 3 | Academic Structure | Sessions, terms, sections, levels, class groups, subjects, subject offerings, teacher assignments, timetable (P1) | P0 / P1 | `academic` |
| 4 | Students & Guardians | Students, Nurtura Student IDs, DOB attestation, **adult student accounts (activation at 18, individual and bulk)**, guardians, student–guardian links, enrolments and their lifecycle (promotion, transfer), sensitive info, emergency contacts, **consent records** | P0 (records M4; activation M9) | `people` |
| 5 | Staff & HR-lite | Staff records, campus assignment, departments; staff attendance and leave (P1) | P0 / P1 | `people` |
| 6 | Attendance & Boarding | Attendance sessions, entries, corrections; boarding houses, roll calls, exeats and movement (P1) | P0 / P1 | `attendance` |
| 7 | Admissions | Applications and admission pipeline; creates students on acceptance | P1 | `admissions` |
| 8 | Teaching & Learning (PRD "Assignments") | Assignments, recipients, acknowledgements, submissions; lesson plans (P1) | P0 / P1 | `teaching` |
| 9 | Academic Records & Grading | Grading schemes, assessment plans and components, scores, result batches and approval, report cards | P0 | `grading` |
| 10 | Examinations & ExamPrep | Question banks, papers, exam sittings, candidate attempts and answers, exam-board content packs | P1 | `exams` |
| 11 | Fees & Ledger | Fee categories and schedules, invoices, discounts, payment evidence, payments, allocations, receipts, journal, balances, bank account instructions | P0 | `finance` |
| 12 | Communication | Announcements and audiences, conversations, messages, meetings, minutes, complaints | P0 / P1 | `comms` |
| 13 | Notifications | Notification requests, recipients, deliveries, templates, preferences, provider adapters, webhooks | P0 | `notify` |
| 14 | Student Development | Observations, development categories, achievements, recognition rules and awards, portfolio | P1 | `development` |
| 15 | Opportunities | Organisers, verification, opportunities, targeting, school and student nominations, outcomes | P2 | `opportunities` |
| 16 | Reporting & Insights | Read models, dashboards, exports, early-warning indicators (P2), **AI assistant** (P2) | P0 → P2 | `reporting` |
| 17 | Support | Tickets, messages, support-access grants | P0 / P1 | `support` |
| 18 | Audit | Audit events, audit archive export | P0 | `audit` |
| 19 | Files & Documents | File objects, attachments, signed URLs, malware scanning, retention | P0 | `files` |
| 20 | Platform Billing & Subscriptions | Plans, prices, tenant subscriptions, billable snapshots, subscription invoices and payments, overdue events | P0 / P1 | `billing` |

Library, inventory, transport and advanced cross-campus operations
(Later) become modules 21+ when their phase starts. They follow the same
rules and need no change to the foundation.

## 2. Inside a module

```
modules/attendance/
  public/            # the ONLY import surface for other modules
    index.ts         #   facade interface, DTO types, domain event types
  api/               # HTTP controllers, request/response mapping
  application/       # use cases (one class/function per use case)
  domain/            # entities, value objects, pure rules (only where rules are rich)
  infrastructure/    # repositories (Drizzle), adapters
  module.ts          # NestJS wiring
```

**KISS rule:** a separate `domain/` layer is mandatory only where the
rules are rich: Fees & Ledger, Grading, Attendance corrections,
Identity linking, Subscription status, Consent, and Exam timing and
scoring. Simple CRUD-like areas (for example subject catalogue
maintenance) go straight from use case to repository. No generic
repositories, no base-entity inheritance hierarchies, and no interface
with only one implementation unless it is a port to an external
provider.

**SOLID, applied pragmatically:**

-   Single responsibility per use case.
-   Dependency inversion only at real seams: provider adapters,
    clock, ID generator, and other modules' facades.
-   Open/closed for things that genuinely vary (notification channels,
    grading formulas, recognition rules, exam-board packs), implemented
    as strategies selected by configuration.

## 3. How modules talk to each other

| Mechanism | Use when | Rules |
|---|---|---|
| **Facade call** (in-process, synchronous) | The caller needs an answer or a guarantee inside its own transaction. Example: Assignments asks Academic Structure "is this staff member assigned to this class and subject?" | Only through `public/index.ts`. Runs in the caller's transaction. Returns DTOs, never ORM entities. |
| **Domain event** (outbox, asynchronous) | A side effect that may run later or fail independently. Example: `attendance.entry_corrected` triggers notifications and read-model refresh. | Written to `kernel.outbox` in the same transaction as the change. Delivered at least once, so handlers must be idempotent. |
| **Read contract** (SQL view) | Reporting needs data from many modules | The owning module publishes a versioned view (`reporting_v1_*`). Reporting reads only those views or its own read models. |

**Forbidden:**

-   Importing another module's internals.
-   Querying another module's tables.
-   Cross-module foreign keys that are not listed in
    [03](03-database-design.md).
-   Circular facade dependencies.

These rules are enforced in CI by `dependency-cruiser` and ESLint
boundaries (see [09](09-repository-structure.md)).

**Database foreign keys across modules** are allowed only toward
foundation entities: `tenant`, `campus`, `student`, `staff_member`,
`guardian`, `app_user`, `class_group`, `academic_term`,
`subject_offering` and `file_object`. They protect integrity without
coupling behaviour.

## 4. Dependency map

Arrows read "depends on (calls the facade of)". Edges from every module
to the foundation layer (Kernel, Audit, Files, Identity & Access,
Tenancy) are implied and omitted for clarity.

```mermaid
flowchart TB
  subgraph Foundation
    K[Kernel]
    AU[Audit]
    FI[Files]
    IA[Identity & Access]
    TN[Tenancy & Config]
  end

  subgraph Core
    AS[Academic Structure]
    SG[Students & Guardians]
    SF[Staff]
  end

  subgraph Operations
    AT[Attendance & Boarding]
    TL[Teaching & Learning]
    GR[Grading & Report Cards]
    FE[Fees & Ledger]
    CO[Communication]
    AD[Admissions P1]
    EX[Exams & ExamPrep P1]
    DV[Development P1]
  end

  subgraph Edge
    NO[Notifications]
    RP[Reporting & Insights + AI P2]
    OP[Opportunities P2]
    SU[Support]
    BI[Platform Billing]
  end

  SG --> AS
  SF --> AS
  AT --> SG
  AT --> AS
  TL --> SG
  TL --> AS
  GR --> SG
  GR --> AS
  GR -. reads attendance summary .-> AT
  FE --> SG
  FE --> AS
  CO --> SG
  CO --> AS
  AD --> SG
  EX --> SG
  EX --> AS
  DV --> SG
  OP --> SG
  OP --> DV
  BI --> SG
  BI --> SF

  AT --> NO
  TL --> NO
  GR --> NO
  FE --> NO
  CO --> NO
  OP --> NO
  BI --> NO
  SU --> NO

  RP -. read contracts .-> AT & TL & GR & FE & SG & EX & DV
```

Rules the map encodes:

-   **Notifications knows nothing about domains.** Each domain module
    owns a small *notification policy*: it maps its own events to a
    `NotificationRequest` (audience, template, priority) and calls
    `Notifications.request()`. Notifications resolves contacts,
    preferences and channels. This keeps the "who gets told what" rules
    next to the domain that understands them.
-   **Platform Billing reads counts through facades**
    (`Students.countBillable(term)`, `Staff.countBillable(term)`) and
    never writes to school data. The restriction rules reach other
    modules only through the capability gate (§6).
-   **Reporting is read-only** and is never called by operational
    modules.

## 5. Domain event catalogue (initial)

Event names are `<module>.<past-tense-fact>`. Payloads carry IDs and the
minimum data needed, never full personal records. Every event carries
`tenant_id`, `campus_id` where relevant, `occurred_at`, `actor` and
`correlation_id`.

| Event | Typical consumers |
|---|---|
| `tenancy.campus_created` | Reporting, Billing |
| `people.student_enrolled`, `people.student_transferred`, `people.student_withdrawn` | Fees (invoice eligibility), Billing (counts), Reporting |
| `people.guardian_linked`, `people.guardian_unlinked` | Identity & Access (cache), Notifications (contact sets) |
| `people.consent_recorded` | Opportunities, Development |
| `people.student_account_activation_started`, `people.student_account_activated`, `people.student_account_suspended` | Notifications (guardians and school), Identity & Access (session revocation on suspension) |
| `people.student_dob_corrected` | Identity & Access (re-evaluate the age gate, revoke sessions if under 18) |
| `attendance.session_submitted` | Notifications (absence policy), Reporting |
| `attendance.entry_corrected` | Audit (already written in the transaction), Reporting |
| `teaching.assignment_published` | Notifications |
| `teaching.assignment_acknowledged` | Reporting |
| `grading.results_published` | Notifications, Reporting, Report-card PDF job |
| `finance.invoice_issued` | Notifications |
| `finance.payment_evidence_submitted` | Notifications (bursar queue) |
| `finance.payment_confirmed` | Notifications (receipt), Reporting |
| `finance.payment_reversed` | Notifications, Reporting |
| `comms.announcement_published` | Notifications |
| `comms.message_posted` | Notifications |
| `notify.delivery_status_changed` | Teaching (delivery view), Reporting |
| `billing.subscription_status_changed` | Kernel capability gate cache, Notifications |
| `exams.attempt_submitted` (P1) | Grading (objective marks), Reporting |
| `exams.attempt_closed` (P1) | Reporting (results release follows grading rules) |
| `development.observation_recorded` (P1) | Reporting |
| `opportunities.nomination_submitted` (P2) | Notifications |

## 6. TD-14: One capability gate

**Problem:** four separate needs all answer the question "may this
tenant use feature X right now?":

-   Demo labels (Functional / Simulated / Planned).
-   Phased rollout and feature flags.
-   Plan entitlements.
-   Subscription restrictions.

Implementing these as four mechanisms would duplicate logic and drift
apart.

**Recommend:** a single `CapabilityGate` in Kernel:

```
can(tenant, capabilityKey) → { allowed, reason }
  reason ∈ planned | simulated | disabled_by_flag | not_in_plan | restricted_overdue
```

It combines:

1.  **The code-defined capability registry.** Each capability has a key,
    a build status (`functional` | `simulated` | `planned`) and a target
    phase. It lives in `packages/capabilities` and is shared with the
    frontends, which drive the demo badges from it.
2.  **Tenant feature flags** (`tenancy.tenant_feature`).
3.  **Plan entitlements** (from Billing).
4.  **Subscription restriction state** (from Billing), which never
    applies to *protected* capabilities.

Protected capabilities (cannot be restricted by Billing):

-   `attendance.record`
-   `boarding.roll_call`
-   `announcements.emergency`
-   `records.view`
-   `data.export`

Controllers declare `@RequiresCapability('ai.assistant')`. Background
jobs check the gate before running non-protected work.

**Alternatives considered:**

-   **A third-party feature-flag service:** good for gradual rollouts,
    but it would still need our own entitlement and restriction logic,
    and adds an external dependency on the request path. One can be
    added later behind the gate if needed.

**Trade-off:** the gate becomes a central dependency, so it must stay
small, cached per tenant for 60 seconds, and invalidated by events.

## 7. Import framework (Kernel)

The PRD requires validated CSV/XLSX imports with preview and duplicate
detection. Instead of one importer per module:

-   Kernel provides the framework: upload, parse, stage rows in
    `kernel.import_row`, validate, preview, commit in batches, error
    report file.
-   Each module registers an **import handler** (column schema,
    row validation, duplicate matching, commit function). P0 handlers:
    students with guardians, staff, opening fee balances.

Commit is idempotent per row (`import_id`, `row_no`), so a failed
commit can safely resume.
