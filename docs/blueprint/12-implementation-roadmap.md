# 12 — Implementation Roadmap and Development Plan

This is the working plan for building Nurtura. It covers the complete
product vision. Phases set **order**, not scope (PRD §0, §11). Breaking
work into milestones never removes a feature.

Durations are not given: they depend on team size and spike results,
and will be estimated once the team is known. Each milestone ends with
something tangible that is reviewed before the next begins.

## 0. How we deliver

1.  **Build, test, demonstrate, review, proceed.** One Phase 1
    milestone at a time. M7 and M8 may overlap if team size allows.
2.  **Vertical slices.** Each milestone delivers working workflows
    (database → API → web/mobile → notifications → audit → tests → demo
    data), never disconnected screens or bare CRUD.
3.  **Universal "done" conditions** for every milestone, in addition to
    its own acceptance criteria:
    -   runs end to end in staging, deployed by the pipeline
    -   backend permissions enforced and covered by the generated
        permission-matrix tests
    -   tenant- and campus-isolation suites pass for every new route
    -   sensitive actions audited
    -   loading, empty, error and offline states designed
    -   the demo seed is extended and passes its consistency check
    -   docs and ADRs are updated
    -   the capability registry status is updated
4.  **Unresolved details do not block unrelated work.** Each milestone
    lists only the decisions it genuinely depends on. Everything else
    uses the documented conservative assumption
    ([13](13-risks-and-open-decisions.md) §2).
5.  **Legal-dependent features** are built but released to schools only
    through the capability gate once their legal review item is cleared
    ([13](13-risks-and-open-decisions.md) §3).

## 1. Phase overview

| Phase | Contents | Ends with |
|---|---|---|
| **0: Validation** | Discovery with schools; critical technical spikes ([15](15-technical-spikes.md)); legal review started | ADRs for the foundation choices; pilot schools committed |
| **1: Operational foundation (P0)** | M1–M10 below | Pilot schools live |
| **2: Workflow automation (P1)** | M11–M16 | — |
| **3: Differentiation and intelligence (P2)** | M17–M19 | — |
| **4: Ecosystem (Later)** | M20–M24 | — |

**Critical spikes before committing to an architectural choice**
(must be done before M1 or M2):

| Spike | Decision it gates |
|---|---|
| S3 | RLS with connection pooling: the tenancy model |
| S4 | Drizzle vs Kysely: the data access layer |
| S1 | Own identity module vs library foundation |
| S2 | Age-gate correctness |
| S5 | Postgres job queue |
| S10 | Ledger posting model |

S6, S7, S8, S9, S11 and S12 must finish before the milestone that uses
them (listed per milestone).

## 2. Phase 1 dependency graph

```mermaid
flowchart LR
  P0[Phase 0<br/>critical spikes] --> M1[M1 Walking skeleton]
  M1 --> M2[M2 Identity and age gate]
  M2 --> M3[M3 Access and school structure]
  M3 --> M4[M4 People and imports]
  M4 --> M5[M5 Attendance]
  M4 --> M6[M6 Notifications, assignments, announcements]
  M5 --> M6
  M4 --> M7[M7 Grading and report cards]
  M4 --> M8[M8 Fees and ledger]
  M7 --> M9[M9 Adult student accounts]
  M8 --> M9
  M6 --> M10[M10 Platform, subscription, pilot readiness]
  M9 --> M10
  M10 --> PILOT((Pilot))
```

## 3. Phase 1 milestones

### M1: Walking skeleton and kernel

| | |
|---|---|
| **Objective** | Prove the whole delivery path with one thin, real workflow |
| **Scope** | Repository, pipeline, environments, kernel, tenancy, minimal sign-in |
| **Features and tasks** | pnpm/Turborepo monorepo; CI (lint, types, boundaries, tests, scans); dev and staging via Terraform; kernel (`inTenant` transactions with RLS, outbox and relay, Graphile Worker, idempotency store, problem+json errors, IDs, clock, capability-gate skeleton); audit writer; tenant and first campus; minimal platform console to create a school; email + password sign-in for an invited proprietor; empty school dashboard |
| **Dependencies** | Blueprint approval; spikes S3 and S4 adopted |
| **Database changes** | Schemas `kernel`, `tenancy`, `identity` (minimal), `access` (membership), `audit`; roles `nurtura_owner` and `nurtura_app`; RLS template; first partitioned table (`audit_event`) |
| **API requirements** | `/auth/sign-in`, `/me`, platform `POST /tenants`, invitation accept; contract package + OpenAPI generation |
| **Frontend requirements** | Web shell (routing, auth state, layout, design tokens); console shell |
| **Security and permissions** | Tenant from path validated against membership (404 otherwise); session cookies; RLS fails closed |
| **Testing** | RLS-coverage introspection; cross-tenant suite skeleton (iterates the contract registry); outbox at-least-once; migrations from empty |
| **Acceptance criteria** | A second school's proprietor cannot see the first school by any route. Pipeline gates all enforced. |
| **Deliverables** | Running staging environment, CI pipeline, ADRs for S3/S4 |
| **Demonstrable outcome** | "Create BrightPath Schools, invite the proprietor, sign in, see the school" |

### M2: Identity and age gate

| | |
|---|---|
| **Objective** | Complete, secure adult identity with the 18+ rule enforced by the backend |
| **Scope** | All sign-in methods, linking, sessions, MFA, recovery, abuse controls, age gate |
| **Features and tasks** | Google OIDC, email + password, phone + password; verification by code or link; linking rules (both sides verified); web sessions and mobile refresh rotation with reuse detection; TOTP MFA, recovery codes, step-up; recovery via verified channel; rate limits and SMS-pumping caps; policy acceptances with 18+ declaration; **age gate in authentication and session validation** with `account_kind`; staff invitations |
| **Dependencies** | M1; spikes S1 and S2 |
| **Database changes** | `identity.*` complete (`app_user.account_kind`, `auth_identity`, `password_credential`, `session`, `policy_acceptance`, verification challenges); `access.invitation` |
| **API requirements** | `/auth/*` (register, verify, sign-in, Google, MFA, refresh, sign-out, recovery); `/me/identities`; `/me/sessions` |
| **Frontend requirements** | Sign-in, registration, verification, MFA set-up, sessions page (web and mobile) |
| **Security and permissions** | No custom crypto; Argon2id; uniform responses; MFA mandatory for privileged roles; every age-gate denial audited |
| **Testing** | Abuse-case suite (enumeration, stuffing, refresh reuse, Google linking attack); age-computation property tests; revocation tests |
| **Acceptance criteria** | One person reaches one account by all three methods. An unverified Google email never auto-links. No session can be created for anyone failing the age gate. |
| **Deliverables** | Identity module and auth screens; external auth design review passed |
| **Demonstrable outcome** | Register a parent by phone, link Google, sign in; proprietor signs in with MFA |

### M3: Access control and school structure

| | |
|---|---|
| **Objective** | A school is fully configured, and staff are scoped exactly |
| **Scope** | Permissions, roles, campuses, academic structure, settings, capability registry |
| **Features and tasks** | Permission catalogue package; system roles; scoped role assignments; policy service and scope predicates; campuses; sessions and terms; sections, levels, class groups with custom names; subjects and offerings; teacher assignments; session rollover (job); settings resolution (campus → school → platform); capability registry with demo labels |
| **Dependencies** | M2 |
| **Database changes** | `access.role`, `role_permission`, `role_assignment`; `academic.*`; `tenancy.tenant_feature` |
| **API requirements** | School config, campuses, academic structure CRUD, rollover, role assignments, `GET /capabilities` |
| **Frontend requirements** | School set-up wizard; structure management; staff role assignment; campus switcher |
| **Security and permissions** | Cannot grant beyond own permissions; teacher scope comes only from `teacher_assignment` |
| **Testing** | Generated permission-matrix suite; cross-campus suite; rollover integrity |
| **Acceptance criteria** | PRD §15 structure criteria met. A campus principal sees only their campus. A second campus is added without migration. |
| **Deliverables** | Generated permission matrix document (from code) |
| **Demonstrable outcome** | Configure two campuses and "Nursery 1A – Sunshine"; assign a teacher; see role-scoped views |

### M4: People and imports

| | |
|---|---|
| **Objective** | Students, guardians and staff exist with correct relationships |
| **Scope** | Student records and lifecycle, guardians and linking, staff (P0 core), imports, basic parent and teacher workspaces |
| **Features and tasks** | Students with Nurtura Student IDs, DOB and DOB attestation; enrolment lifecycle (promotion, repetition, transfer, withdrawal); guardians, staff-controlled linking, guardian invitations; staff records; CSV/XLSX import framework with preview, errors and duplicate detection; parent workspace (all linked children, web + mobile); teacher workspace shell |
| **Dependencies** | M3 |
| **Database changes** | `people.student`, `guardian`, `student_guardian`, `enrolment`, `staff_member`, `staff_campus`, `consent_record`, `student_sensitive_note`; `kernel.import_job` and `import_row` |
| **API requirements** | Students, guardians, links, invitations, staff, transfers, promotions, imports, `/me/children` |
| **Frontend requirements** | Student list and profile, guardian linking, import wizard with preview, parent child-switcher |
| **Security and permissions** | No account or credential exists for any student; Student ID never links a parent; sensitive notes encrypted with every read audited |
| **Testing** | Relationship-scope tests; under-18 access suite; import idempotency; enrolment constraints |
| **Acceptance criteria** | One parent sees three children across campuses. A campus transfer keeps one record. An import with errors previews without committing. |
| **Deliverables** | People module and import handlers (students with guardians, staff) |
| **Demonstrable outcome** | Scenario J (one parent, three children); import a class from a spreadsheet |

### M5: Attendance

| | |
|---|---|
| **Objective** | The daily register is faster than paper and fully accountable |
| **Scope** | Registers, corrections, history, summaries, mobile offline drafts |
| **Features and tasks** | Daily and subject-period registers; tenant status codes; bulk marking; corrections with reason; history with the point-in-time disclaimer; summaries; mobile register with offline queue and explicit "Not yet sent" state |
| **Dependencies** | M4; spike S11 |
| **Database changes** | `attendance.attendance_session`, partitioned `attendance_entry`, `attendance_correction`; `tenancy` attendance status codes |
| **API requirements** | Register `PUT` with idempotency and `If-Match`; submission; corrections; history; summaries |
| **Frontend requirements** | Fast mobile register (one tap per student, mark-all-present); correction dialog; history view |
| **Security and permissions** | `attendance.mark` relationship-scoped; corrections need reason and permission |
| **Testing** | Correction audit; offline replay idempotency; `412` conflict handling; performance budget |
| **Acceptance criteria** | 40 students marked in under a minute on a low-end Android phone. Originals preserved. Offline drafts never shown as sent. |
| **Deliverables** | Attendance module; teacher usability check with pilot teachers |
| **Demonstrable outcome** | Scenario B (attendance audit) |

### M6: Notifications, assignments and announcements

| | |
|---|---|
| **Objective** | Schools reach parents reliably and honestly, through the cheapest effective channel |
| **Scope** | Notification pipeline, guardian communication lifecycle, messaging cost controls, assignments, announcements, absence alerts, conversations (P0 core) |
| **Features and tasks** | Pipeline with in-app, push, email, SMS and WhatsApp adapters plus simulators; delivery states; fallbacks; quiet hours; priority lanes; **notification classes and the guardian lifecycle** (general messages only to guardians with an actively enrolled child; post-enrolment-allowed messages); fair-use metering and soft limits (messaging included in the subscription); assignments (create, preview, publish, recipients, acknowledgement, submissions); announcements (audiences, approval, emergency); absence notifications; parent–teacher conversations |
| **Dependencies** | M4, M5; spikes S5 and S7 |
| **Database changes** | `notify.*` (notification with class, partitioned delivery, template with `post_enrolment_allowed`, contact preference); `teaching.assignment`, `assignment_recipient`; `comms.announcement`, `announcement_audience`, `conversation`, `message`; `billing.message_usage` |
| **API requirements** | Assignments, announcements, conversations, `/me/notifications`, contact preferences, provider webhooks |
| **Frontend requirements** | Assignment composer with parent-message preview; delivery status view; announcement composer; parent inbox; conversations |
| **Security and permissions** | Messages about minors go only to guardians; minimal personal data in SMS; broadcast permissions; webhook signature checks |
| **Testing** | Idempotent fan-out; provider failure and circuit breaker; lifecycle eligibility (last child leaves ⇒ no general messages); fair-use thresholds (critical never blocked) |
| **Acceptance criteria** | Sent, delivered, acknowledged and submitted stay distinct. A provider outage doesn't block assignment creation. A guardian whose last child left gets no general announcements but does get a flagged results notice. |
| **Deliverables** | Notifications, Teaching and Communication modules; provider ADR (S7) |
| **Demonstrable outcome** | Scenario A (nursery assignment); Scenario G (resumption notice and PTA) |

### M7: Grading and report cards

| | |
|---|---|
| **Objective** | Results flow from score entry to published report cards with approvals |
| **Scope** | Grading configuration, scores, result batches, report cards, parent results view |
| **Features and tasks** | Grading schemes and components (pilot variants); score-entry grids; submit, approve, publish, reopen with reason; frozen report-card snapshots and PDFs; comments; parent results view |
| **Dependencies** | M4; spike S12 |
| **Database changes** | `grading.*` |
| **API requirements** | Grading config, score grids (bulk upsert), result batch actions, report-card generation (async), PDF signed URLs |
| **Frontend requirements** | Score grid (keyboard-fast), approval queue, report-card preview, parent results page |
| **Security and permissions** | `scores.enter` relationship-scoped; publish and reopen by leadership only; published snapshots immutable |
| **Testing** | Grading property tests (weights, bands, rounding); snapshot immutability; PDF regression |
| **Acceptance criteria** | Each pilot school's report card reproduced. Published results change only through reopening with a reason. |
| **Deliverables** | Grading module, report-card templates signed off by pilot schools |
| **Demonstrable outcome** | One class's term results through to parents |

### M8: Fees and ledger

| | |
|---|---|
| **Objective** | Fees are billed, evidenced, confirmed and reconciled, and evidence is never mistaken for payment |
| **Scope** | Fee configuration, invoicing, evidence, confirmation, allocation, receipts, statements, reversals, bank accounts, reconciliation |
| **Features and tasks** | Categories and schedules; invoice runs (async); discounts; evidence submission; bursar confirmation with allocation and gapless receipts; statements; reversals (step-up); bank accounts with dual approval; term close; nightly reconciliation |
| **Dependencies** | M4; spike S10 |
| **Database changes** | `finance.*` with balance trigger, append-only grants and triggers, receipt counters |
| **API requirements** | Fee config, invoice runs, evidence, payments, reversals, statements, receipts, bank accounts, summaries |
| **Frontend requirements** | Bursar evidence queue and confirmation; parent statement, bank details and evidence upload |
| **Security and permissions** | Separation of duties; step-up for reversals and bank changes; bank numbers encrypted at field level |
| **Testing** | Ledger property tests; immutability; receipt concurrency; reconciliation alert |
| **Acceptance criteria** | Evidence alone never confirms. Every balance rebuilds from the journal. The application cannot update or delete journal rows. |
| **Deliverables** | Fees & Ledger module; 30 clean nightly reconciliations in staging |
| **Demonstrable outcome** | Scenario E (fees) |

### M9: Adult student accounts

| | |
|---|---|
| **Objective** | School management can activate accounts for students who have turned 18, individually and in bulk, safely |
| **Scope** | Eligibility, individual and bulk activation, controlled reveal, delivery methods, redemption, adult-student dashboard |
| **Features and tasks** | Eligibility query (active enrolment, attested DOB, 18+); individual activation with one-time code; **controlled in-office reveal** (one student, shown once, auto-hides); bulk activation job (one code per student, never listed together; in-office queue, guardian or student-contact delivery); redemption with age re-check, own credentials and contact verification; adult-student dashboard (own attendance, results, report cards, assignments, announcements, exam results, **fees: status, amount payable, balance, statements, receipts**); suspension on DOB correction |
| **Dependencies** | M2 (identity), M4 (students), M7 (results), M8 (fees). Legal item L1 gates **release to schools**, not the build. |
| **Database changes** | `people.student_account`, `student_account_activation`, `student_account_activation_batch` |
| **API requirements** | Eligible list, individual activation, activation batches, one-time reveal, revocation, suspension, `/auth/student-account/activate`, `/me/student-record` |
| **Frontend requirements** | Admin eligible-students list with bulk select; activation wizard; full-screen reveal view; student activation page; adult-student dashboard (web and mobile) |
| **Security and permissions** | `student_account.activate`; recent re-authentication to reveal; codes hashed, single use, 5-attempt lock; age re-checked at every step and on every request; parents never get the student's credentials |
| **Testing** | Under-18 refusal at every step (including the exact birthday minute); reveal-once; bulk never exposes codes together; DOB-correction revocation; adult scope tests (no admin access; fees visible) |
| **Acceptance criteria** | No account or credential can exist for anyone under 18. Bulk activation of 50 students creates 50 independent activations. A revealed code cannot be revealed again. The adult sees their fees; parents keep their access. |
| **Deliverables** | Activation workflows and adult-student dashboard (behind the capability gate until L1 is cleared) |
| **Demonstrable outcome** | "Chris turns 18": the administrator activates and reveals; Chris activates and sees his dashboard. Then a bulk SSS 3 activation. |

### M10: Platform, subscription and pilot readiness

| | |
|---|---|
| **Objective** | Nurtura can be operated, supported and billed, and is safe to pilot |
| **Scope** | Support centre, platform console, subscription foundation, export, hardening, capacity validation, pilot onboarding |
| **Features and tasks** | Support tickets and support-access grants; console (tenants, tickets, dead letters, provider health, messaging cost dashboard, billing); plans (messaging included, configurable fair-use allowance), billable snapshots, manual invoices and payments, overdue warnings, restrictions via the capability gate, full export; capacity validation ([10](10-testing-strategy.md) §6); penetration test; restore drill; DPIA; accessibility pass; runbooks; pilot onboarding |
| **Dependencies** | M6, M9; spike S9 |
| **Database changes** | `support.*`, `billing.*` |
| **API requirements** | Support, subscription (school view), exports, platform API (tenants, billing, support) |
| **Frontend requirements** | Support centre, subscription page, export page, platform console screens |
| **Security and permissions** | Platform realm separate (company SSO plus hardware keys); support access only through school-approved grants; protected capabilities never restricted |
| **Testing** | Capability-gate tests; export completeness; full E2E suite (scenarios A–K); load and capacity runs |
| **Acceptance criteria** | All PRD §15 criteria met. No open high or critical pen-test findings. Restore drill passed. |
| **Deliverables** | Pilot-ready release; capacity and cost ADR; runbooks |
| **Demonstrable outcome** | Scenarios H, I and K; pilot schools live with their real structure |

## 4. Phase 2: Workflow automation (P1)

Order is revisited with pilot evidence.

| Milestone | Delivers |
|---|---|
| M11 Communication and staff extended | Meeting requests, escalation, response ownership, communication hours, read indicators; staff attendance, leave, workload, outstanding submissions; support dashboard |
| M12 Admissions and timetable | Admission pipeline → enrolment; timetable; lesson plans with review |
| M13 Student development | Observations with revisions and visibility, achievements, recognition rules and awards, portfolio with consent |
| M14 Boarding | Houses, roll calls (reusing attendance), exeats, departure and return, missing-student escalation |
| M15 CBT and ExamPrep | Full [examination architecture](14-examination-architecture.md); requires spike S8. Scenario D. |
| M16 Subscription automation and transfers | Payment-provider adapter for subscriptions, reminders, renewal; consented record transfer between Nurtura schools; passkeys; refinements of adult-student permissions from pilot feedback |

## 5. Phase 3: Differentiation and intelligence (P2)

| Milestone | Delivers |
|---|---|
| M17 Opportunity Network | Organisers, verification, moderation, targeting, nominations with guardian consent, outcomes; adult students can view relevant opportunities (Scenario F) |
| M18 Analytics and early warning | Read models, dashboards, transparent rule-based indicators, multi-campus analytics |
| M19 School assistant | Tool layer for adult users, refusals, budgets, audit, human confirmation |

## 6. Phase 4: Ecosystem (Later)

| Milestone | Delivers |
|---|---|
| M20 | Library and inventory |
| M21 | Transport |
| M22 | Advanced cross-campus operations |
| M23 | Local-network CBT with the same timing and closure rules |
| M24 | Accounting export, bank-statement matching, improvement plans, regional cells |

## 7. Team shape (recommendation)

Phase 1:

-   1 principal/tech lead
-   3–4 full-stack TypeScript engineers (PostgreSQL and React Native
    strength)
-   1 product designer
-   1 QA/automation engineer
-   part-time DevOps/security support
-   a product owner with school-operations knowledge

Platform support from pilot onwards.
