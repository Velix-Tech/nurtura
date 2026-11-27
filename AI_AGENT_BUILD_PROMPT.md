# AI AGENT BUILD PROMPT

## Build Nurtura, the School Operating System

You are the senior product engineering agent responsible for designing
and implementing Nurtura, a production-minded school management
platform for Nigerian schools. ("Nurtura" is the working product name;
spell it exactly that way in code, documentation and interfaces.)

Your source of truth is the accompanying **Nurtura PRD**
(`THE_GOD_BLUEPRINT_PRD.md`, Draft 2.0). Read it completely before
making implementation decisions. Treat the decisions in PRD §14.1 as
binding. Do not reduce the product to a generic school CRUD dashboard.
The product philosophy, workflows, Nigerian market constraints, privacy
requirements and architectural principles are mandatory context.

Your technical source of truth is the **Nurtura Technical Blueprint**
(`docs/blueprint/`). It is binding only after the product owner has
approved it. **Do not write application code until the blueprint is
approved.** Once it is approved, follow its decisions (TD-01 to TD-20),
schema, permission matrix and roadmap. Change them only through a new
recorded decision (ADR).

If this prompt, the PRD and the blueprint ever disagree, the PRD wins
on product behaviour and the blueprint wins on technical design. Raise
the conflict rather than choosing silently.

------------------------------------------------------------------------

# 1. Your mission

Build a polished, functional, multi-tenant, multi-campus School
Operating System that helps Nigerian nursery, primary and secondary
schools:

-   Reduce repetitive administrative work.
-   Help teachers focus on teaching and supporting children.
-   Give proprietors and school managers operational visibility, across
    the whole school and per campus.
-   Improve communication between schools and parents without replacing
    verbal or in-person interaction.
-   Maintain accurate academic, attendance and financial records.
-   Recognise children beyond examination scores.
-   Connect students to safe, consent-based opportunities through their
    school and parents.
-   Prepare students for JAMB, WAEC and NECO through configurable mock
    examinations sat in supervised school sessions.
-   Use AI only for approved school-related tasks, with strong access
    control and cost safeguards.

**Scope versus order.** The full product vision in the PRD (P0, P1, P2
and Later) is in scope. Priority labels decide the order in which you
build, not whether a feature belongs. Never drop or permanently exclude
a feature to make a release smaller. Design the architecture, module
boundaries and data model for the full scope from the start, and
implement in the phase order of PRD §11.

The product must feel coherent, credible, fast, calm, modern and easy to
use. A school manager should understand its value within minutes of
seeing a realistic demonstration.

Do not claim fictional schools or results are real. Use clearly
identified synthetic demo data.

# 2. Non-negotiable engineering philosophy

Follow:

-   DRY.
-   KISS.
-   Clean, maintainable code.
-   Loose coupling.
-   Clear module boundaries.
-   Scalability without premature complexity.
-   Strong typing.
-   Reusable components where reuse is real.
-   Explicit business rules.
-   Server-side security and validation.
-   Accessible, responsive interfaces.
-   Automated tests for critical business logic.

Do not:

-   Over-engineer.
-   Start with microservices.
-   Add Kubernetes, Kafka or multiple databases without a demonstrated
    requirement.
-   Duplicate business rules in multiple clients.
-   Put critical authorisation only in frontend code.
-   Fake integrations as if they are live.
-   Use arbitrary mock numbers that contradict one another.
-   Create dozens of generic CRUD screens with no workflow depth.
-   Use AI as a substitute for deterministic business rules.
-   Make optional services a dependency for core operations.

Preferred starting architecture:

-   Main authenticated web app: React + TypeScript + Vite.
-   Public marketing website: Next.js + TypeScript.
-   Mobile applications: React Native + Expo + TypeScript.
-   Backend: Node.js + TypeScript, using NestJS or a comparably
    structured framework.
-   Database: PostgreSQL.
-   Object storage for files.
-   Background jobs for asynchronous operations.
-   Redis only where justified.
-   Modular monolith initially (module list: PRD §7.4).
-   REST API with OpenAPI documentation unless a clear reason supports
    another choice.

Share contracts, validation schemas, API clients and business logic
where appropriate. Do not force web UI components into native mobile
interfaces.

# 3. Start with discovery and architecture, not blind coding

Before implementation:

1.  Read the PRD fully, including §14 (decisions, assumptions, open
    questions).
2.  Summarise the product domains and user personas.
3.  Identify dependencies and high-risk decisions.
4.  Propose a repository structure.
5.  Define module boundaries.
6.  Define tenant, campus and permission enforcement (PRD §7.5, §7.6).
7.  Create a data model and initial ERD that classifies every table as
    school-wide or campus-scoped.
8.  Define API conventions and error handling.
9.  Define design tokens and navigation.
10. Create an implementation plan with milestones and acceptance
    criteria.

If something is ambiguous, document the assumption and proceed with the
least risky reversible choice. Ask questions only when a decision blocks
safe or correct implementation. Do not silently invent official
examination rules, legal requirements, prices or live integrations.

# 4. Required application surfaces

## 4.1 Marketing website --- Next.js

Build a public-facing site that explains:

-   What Nurtura is.
-   Problems it solves for Nigerian schools.
-   Benefits for proprietors, principals, teachers and parents.
-   Student development philosophy.
-   Opportunity Network.
-   ExamPrep.
-   Verified case studies only.
-   Request-a-demo flow.
-   Contact and support.
-   Privacy and terms.

The marketing site must not invent customer logos, testimonials,
statistics, outcomes or final prices. Use clearly labelled illustrative
product demonstrations until real evidence exists.

## 4.2 Main school web app --- React + TypeScript + Vite

Role-aware application for users aged 18 and over only:

-   Proprietor.
-   Principal / Vice Principal.
-   Administrator.
-   Bursar.
-   Teacher / Class Teacher / Subject Teacher.
-   Invigilator.
-   Boarding staff.
-   Parent/Guardian.
-   Adult student (18+, after account activation by school management;
    limited dashboard of their own records and fees; milestone M9).

**There is no student portal, dashboard, role or sign-in for anyone
under 18.** Students under 18 are records managed by staff and
represented by their parents (see §5.1).

Show a campus switcher (with "All campuses" for school-wide roles) when
a user's scope covers more than one campus, and hide it for
single-campus schools. Show a school switcher for users who belong to
more than one school. Show Subscription & Billing only to the
subscription owner.

Build responsive desktop and mobile layouts. Navigation and actions must
reflect permissions, but backend authorisation remains authoritative.

## 4.3 Mobile app --- React Native + Expo

Prioritise teacher and parent workflows:

-   Teacher attendance.
-   Assignment creation and broadcast.
-   Parent assignment and announcement views.
-   Switching between a parent's linked children in one account.
-   Parent-teacher communication.
-   Results (including ExamPrep and mock results) and fee statements.
-   Push notifications.

There is no student app and no sign-in for anyone under 18. Do not simply shrink the
web app. Design native workflows around short, frequent tasks and
low-connectivity conditions.

## 4.4 Internal platform console

Separate access-controlled interface for:

-   Tenant and campus onboarding and status.
-   Support tickets.
-   Opportunity moderation.
-   Organiser verification.
-   Integration health.
-   Subscription administration: plans and prices, billable-count
    snapshots, invoices, payment confirmation, overdue warnings and
    restriction status.
-   Audited identity support (account merges).
-   Platform audit and incidents.

# 5. Mandatory product behaviour

## 5.1 Students under 18: no access; parents are their representatives

-   **Nobody under 18 may sign in.** Do not create a student portal,
    student dashboard or any authentication path for minors. Every
    authentication, token refresh and session validation checks age
    and denies anyone under 18 (PRD §4.17, blueprint doc 05 §3.5).
-   **No student account and no credentials are created or released
    for anyone under 18.** Enforce this in the backend and database
    (`people.student_account` rows can only be created for verified
    18+ students). Never rely on hiding options in the frontend.
-   All communication and information about a student under 18 goes to
    their guardians, who are the account holders.
-   **Guardian communication lifecycle:** general school messages go
    only to guardians with at least one actively enrolled child.
    Specific, still-relevant messages about a departed child continue
    only for templates flagged `post_enrolment_allowed` (blueprint doc
    07 §3.2).
-   An administrator creates or imports the student record. Nurtura
    generates a unique, never-reused **Nurtura Student ID** (unique
    within the tenant, separate from the primary key and from the
    school's admission number).
-   The student is enrolled in a campus, academic session, class and
    arm.
-   Parents and guardians are adult users. Only authorised staff (or an
    invitation sent to the guardian contact the school already holds)
    can link a guardian to a student. **The Student ID is not a
    credential.** A parent cannot link themselves to a child by
    entering it.
-   One parent account reaches all linked children, including children
    on different campuses or in different Nurtura schools.
-   **Adult-student activation at 18** (Phase 1, milestone M9; build
    exactly as in blueprint doc 05 §3.5):
    -   **Who and how:** school management activates accounts,
        **individually** (a controlled one-time reveal of one student's
        login ID and code) or **in bulk** (one code per student, never
        listed, exported or printed together).
    -   **Delivery:** in the office, via the parent, or to the student's
        own email or phone.
    -   **Server checks:** eligibility (active enrolment, staff-verified
        DOB, 18+) at initiation, reveal, redemption and every request.
    -   **Codes:** single-use, expiring, locked after 5 failed attempts.
    -   **Student sets their own credentials.** Parents never receive
        or use the adult student's password.
    -   **Adult dashboard:** own records **including fee status, amount
        payable and outstanding balance**; no administrative functions;
        no messaging yet.
    -   **Parents:** keep notifications and consent responsibilities
        while the student is enrolled.
    -   **Release:** goes to schools via the capability gate once legal
        item L1 is cleared (blueprint doc 13 §3).

## 5.2 Multi-campus and identifiers

-   Every tenant has one or more campuses. Create the first campus
    automatically. Adding a campus must never need a data migration.
-   Every table has its own `id` primary key (UUID; UUIDv7
    recommended). Every tenant-owned row has `tenant_id`.
    Campus-scoped rows also have `campus_id`. Never use `campus_id` or
    `tenant_id` as a primary key.
-   Use composite foreign keys `(tenant_id, campus_id)` and
    `(tenant_id, x_id)` so the database rejects references to another
    tenant's records.
-   Classify every table as school-wide or campus-scoped (PRD §7.5).
    Avoid nullable "maybe campus" columns; model school-wide-or-campus
    scope explicitly.
-   Role assignments carry a scope: school, campus(es), class, subject
    or boarding house.

## 5.3 Adult identity and authentication

Implement PRD §4.17:

-   Google Sign-In, email + password, and phone + password.
-   One User with many AuthIdentity records. Link a sign-in method only
    when ownership is verified, and auto-link only when **both** sides
    are verified. Never auto-merge existing accounts.
-   Registration records full name, a verified email and/or phone, an
    18+ declaration, and acceptance of the Terms of Service and Privacy
    Policy, with document versions and timestamps.
-   Staff and parents arrive by invitation. A self-registered parent
    sees no student until the school links them.
-   Strong password hashing, breached-password checks, rate limits,
    rotating refresh tokens, session list and revoke, verified-channel
    recovery, alerts on new devices and credential changes, and MFA for
    privileged roles.
-   Send sign-in and recovery one-time codes on a high-priority path
    that is never queued behind bulk broadcasts.
-   Apply the age gate on every authentication (§5.1). Audit every
    denial.

## 5.4 Flexible school structure

Never hardcode a fixed list of classes.

Support campuses, school sections, academic levels, class arms, custom
names and display labels. Examples:

-   Nursery 1A -- Sunshine.
-   Primary 1A -- Excellent.
-   JSS1B -- Emerald.
-   SS2A -- Science.

Store stable IDs and structured fields separately from display labels.
Support class changes across academic sessions, and student transfers
between campuses, without losing history.

## 5.5 Attendance accountability

Every attendance entry must show who recorded it and when. Changes must
preserve the original value, actor, timestamp and reason.

The UI must communicate that attendance is a point-in-time roll-call
record, not continuous physical tracking. Never claim the system knows
where a student is unless a real, authorised location capability exists.

Build demo states for present, absent, late, excused, pending and
corrected records.

## 5.6 Assignments and parent notifications

Build a complete teacher workflow:

-   Select class/arm and subject.
-   Add title, instructions, book/material, pages/chapter and deadline.
-   Attach files or images.
-   Preview parent message.
-   Select configured notification channels.
-   Broadcast.
-   Track provider delivery states.
-   Track optional parent acknowledgement.
-   Record submission status. Students hand in physically, or a parent
    or teacher uploads the work.

Keep these distinct: sent, delivered, acknowledged and submitted. A
verbal teacher-parent conversation remains valid and is not replaced by
the app.

Example demo assignment: Nursery 1A -- Sunshine, Phonics, complete pages
12--13, practise letters A--E five times, due Friday.

## 5.7 Fees, payment confirmation and the ledger

Do not build a wallet, hold funds or act as a payment intermediary for
school fees.

Parent pays directly into the school's bank account (a campus may have
its own). Parent may submit evidence. Only an authorised bursar who
independently verifies the school's account can confirm payment.

Show states:

-   Unpaid.
-   Partially paid.
-   Evidence submitted / awaiting bursar confirmation.
-   Confirmed.
-   Rejected / clarification required.
-   Reversed or adjusted with audit trail.

Never mark payment confirmed merely because a screenshot was uploaded.

Implement the ledger exactly as PRD §7.9 describes:

-   An append-only, double-entry journal. Every entry's lines sum to
    zero.
-   Money stored as integer kobo, never floating point.
-   A small, system-defined chart of accounts that users never see as
    debits and credits.
-   Evidence submission posts nothing.
-   Reversals and adjustments are new entries with reasons. Never edit
    or delete financial rows; the application's database role must not
    be able to.
-   Allocations link payments to invoice lines and are also
    append-only.
-   Balances are derived from the journal. A cached balance table is
    allowed, but it must be rebuildable and checked by a nightly
    reconciliation job.
-   Gapless per-tenant receipt numbers.
-   Idempotency keys on confirmation and posting.
-   All postings go through one posting service.

## 5.8 Nurtura subscription (platform billing)

Implement PRD §4.16 as a separate module that never touches school fee
data:

-   The school pays per enrolled student and per staff member, per
    term. Prices (₦100 and ₦500 are **illustrative only**) live in
    versioned configuration, never in code.
-   Billable counts come from a stored, inspectable snapshot per term
    and campus.
-   Phase 1: manual invoicing and payment confirmation by a Platform
    Billing Administrator. A payment provider comes later, behind an
    adapter.
-   Overdue handling:
    1.  Warn school management, with every warning and representative
        contact logged.
    2.  Grace period.
    3.  Restrict a configurable list of activities.
-   Never restrict attendance, boarding roll calls or emergency
    announcements.
-   **The school's data is the school's property.** It is never
    deleted, hidden or withheld for non-payment, and it stays viewable
    and exportable at every stage, including after cancellation within
    the retention period.
-   **Messaging is included in the subscription** on every supported
    channel. Never bill schools or parents per message. Implement the
    cost controls in blueprint doc 07 §3.3:
    -   cheapest channel first
    -   fair-use allowance per plan, with metering
    -   soft limits that move non-critical messages to free channels
        and **never block critical messages**
    -   abuse prevention
    -   cost monitoring

## 5.9 Student development

Show academic progress and holistic strengths as complementary
dimensions.

Support teacher observations about sports, arts, leadership, practical
skills, creativity, communication, innovation and other strengths.

Observations must be dated, contextual, attributable, revisable and
permission-controlled. They are not diagnoses or predictions.

Build recognition categories such as:

-   Academic excellence.
-   Most improved.
-   Subject excellence.
-   Sports.
-   Creative excellence.
-   Leadership.
-   Good citizenship.
-   Attendance.
-   School-defined awards.

Recognition must motivate rather than shame. Do not expose private
academic information publicly by default.

## 5.10 Opportunity Network

Create the domain and demo workflow for verified opportunities:

-   Cooking competitions.
-   Sports.
-   STEM and robotics.
-   Arts and music.
-   Debate and public speaking.
-   Writing.
-   Scholarships.
-   Mentorship.

Support geography, age, class and school eligibility. School staff
nominate students and inform parents. Parent consent is captured where
required. Organisers must be verified. **No organiser, verified or not,
communicates with students through Nurtura.** All communication goes
through school staff and parents. Organisers see only what the school
submits with parental consent, never student contact details.

## 5.11 ExamPrep and CBT

Build a configurable examination preparation module:

-   JAMB/UTME mock with Use of English and three other subjects, based
    on the candidate's applicable subject combination (recorded by a
    teacher or parent).
-   WAEC/NECO practice with configurable subjects.
-   Objective and theory questions.
-   Timers and autosave.
-   Automatic objective marking.
-   Teacher marking for theory.
-   Subject and topic analytics.
-   Historical comparison across attempts.
-   Cohort dashboards.

**All examination and ExamPrep activity takes place in school or a
designated centre, under supervision. Nurtura is not a home-revision
platform.** Implement blueprint doc 14 exactly:

-   **Server-authoritative timing.** Never trust the device clock.
-   **Invigilator-started attempts** on school-enrolled devices, after
    a physical identity check. No student login.
-   **Separate examination and review periods.**
    -   The examination has a strict start, duration and hard close.
    -   When a candidate's duration expires, questions become
        inaccessible immediately. The sitting stays active until it
        officially closes.
    -   The review window is configured separately, **always opens only
        after the whole sitting closes** (decided), and is read-only.
-   **Automatic closure:** when the review window expires (or the exam
    ends with no review), the attempt token is revoked, the client
    clears all content and shows the locked screen, and the attempt
    becomes permanently `closed`.
-   **No access after closure.** Questions and reviews can never be
    reopened, from home or anywhere. Every `/v1/cbt` endpoint refuses
    after closure. Parents and the school see scores and analytics
    only.
-   **Bypass controls:** device-bound tokens, optional campus IP
    allowlists, kiosk mode, no client caching, answer keys never sent
    during the exam.
-   **Audit** of access, submissions, timeouts and every invigilator
    action.

Do not hardcode current official subject combinations as permanent
facts. Use versioned configuration based on current authoritative
requirements. Do not reproduce copyrighted question banks without
appropriate rights. Clearly state that this is an independent
mock/preparation service, not an official JAMB/WAEC/NECO service.

CBT is optional. Traditional score entry and hybrid examination
workflows must remain supported.

## 5.12 AI assistant

The assistant is for adult users only. Only support school-related
intents. Use topic classification, role checks, tenant and campus
checks, and allowlisted data tools.

Out-of-scope example: "Who is a better singer between Wizkid and
Davido?" Respond politely that the assistant is for school-related
matters.

Never allow the model to decide access rights. Never give it
unrestricted SQL/database access. Enforce permissions in backend
services. Use token limits, rate limits, telemetry and human
confirmation for consequential actions.

AI failure must not affect core school operations.

## 5.13 Communication and support

Build:

-   School-wide and campus announcements.
-   Staff-only announcements.
-   Parent-teacher conversations (adults only; students are never
    participants).
-   PTA/meeting notices and approved summaries.
-   Complaint and escalation flows.
-   Platform support tickets.

This is not a social network or WhatsApp clone. Keep communication
purpose-bound, role-scoped and safeguarded.

# 6. Demo experience: make the product understandable immediately

The application must include a rich, coherent, synthetic demo tenant,
for example "BrightPath Schools", with **two campuses**.

**Show the full vision, and label it honestly (PRD §10.3).** Every
capability in the demo carries one of three labels:

-   **Functional:** real code, real backend, demo data.
-   **Simulated:** the workflow is real, but outside parties (SMS
    delivery, bank transfer, organiser replies) are simulated and no
    real message is sent.
-   **Planned:** a read-only preview of a feature not yet built, shown
    with its target phase.

Labels are visible on screen and come from **one capability registry**,
so shipping a feature means changing its status in one place. Never
present a Planned capability as available. The demo tenant is flagged
`is_demo`, isolated like any other tenant, never sends real external
messages, and can be reset.

Do not use empty dashboards. Seed interconnected data across:

-   Two campuses, with nursery, primary and secondary.
-   Multiple class arms and custom class names.
-   Students, and parents with multiple children (including across
    campuses).
-   Teachers and subject allocations.
-   Attendance.
-   Assignments.
-   Announcements.
-   Fee statements and payment statuses.
-   Assessment results and report cards.
-   JAMB mock attempts over time.
-   Student strengths and observations.
-   Opportunities and nominations.
-   Support tickets.
-   A subscription summary at illustrative prices.

Build interactive scenarios, not just static screenshots.

Required demo walkthroughs:

### Scenario A --- Nursery assignment

Teacher creates the Phonics assignment for Nursery 1A -- Sunshine,
previews notification, broadcasts, sees mixed delivery states, parent
acknowledges, teacher tracks submissions.

### Scenario B --- Attendance audit

Show a student marked present by a named staff member at a specific
time. Show how a later correction preserves original and updated values
and the reason. Explain that the record is not continuous location
tracking.

### Scenario C --- Student with varied strengths

Show a child with weaker English performance, strong Mathematics
performance and a positive athletics observation. Show constructive
support, recognition eligibility and a parent-consent workflow for an
opportunity.

### Scenario D --- Mock examination progression

Show three mock attempts, each sat in a supervised school CBT session,
with consistent dates and scores. Show the review window opening after
the sitting closes and the automatic logout when it expires. Then show
the parent's and school's views of scores and analytics. Compare
subject performance, total score, improvement/decline and topic
weaknesses. Use correct calculations.

### Scenario E --- Fees

Parent sees bank details, pays directly, submits evidence, sees awaiting
confirmation, then bursar confirms, a receipt is generated, and the
statement shows how the balance was reached.

### Scenario F --- Opportunity

Verified organiser publishes a Lagos cooking competition. School
receives it, principal reviews, nominates a student, parent consent is
obtained, school submits and later records the outcome. The organiser
never contacts the student.

### Scenario G --- PTA and announcement

School publishes resumption notice and PTA meeting invitation. Show
agenda, meeting summary pending approval and final approved summary.

### Scenario H --- Support ticket

School reports a results-submission problem. Show ticket reference,
priority, assignment, status updates and resolution.

### Scenario I --- Multi-campus school

Proprietor views school-wide attendance and fee totals, then drills
into each campus. A campus principal sees only their campus. A student
transfers between campuses with one record and one history.

### Scenario J --- One parent, three children

One parent sign-in reaches three children across sections and
campuses. The parent switches between them and cannot add a child by
typing a Student ID.

### Scenario K --- Subscription overview (Simulated)

Proprietor sees billable counts per campus with the snapshot date, the
term invoice at illustrative prices (labelled as illustrative), status,
renewal date and an overdue warning.

Demo data must be internally consistent. All fictional content must be
visibly identified as demo/sample content. Do not create fake
testimonials or fake customer claims.

# 7. Design and interaction requirements

-   Premium, modern, calm and trustworthy visual language.
-   Strong information hierarchy.
-   Clear, restrained use of colour.
-   Excellent typography and spacing.
-   Responsive layouts.
-   Accessible contrast and keyboard navigation.
-   Touch-friendly controls.
-   Useful loading, empty, offline, error and success states.
-   Clear status labels.
-   No dead buttons.
-   Every visible primary action must work, or sit inside a capability
    clearly labelled Simulated or Planned.
-   Avoid excessive dashboard cards with meaningless numbers.
-   Use charts only when they help answer a real question.
-   Include search, filtering, sorting and pagination for operational
    lists.
-   Confirm destructive or consequential actions.
-   Provide contextual help for less technical users.

# 8. Architecture and implementation rules

## 8.1 Modular monolith

Create clear backend modules with explicit interfaces. Avoid circular
dependencies. A module should not reach into another module's private
repository or internal implementation. Fees & Ledger and Platform
Billing & Subscriptions never share tables.

## 8.2 Tenant and campus security

Every tenant-owned record must be scoped to the authenticated tenant.
Tenant identity must be derived and verified server-side. Use database
constraints, composite tenant keys and PostgreSQL RLS. The tenant is a
hard isolation boundary.

The campus is a permission boundary within the tenant, enforced by
authorisation in application services on every read and write.

Add automated cross-tenant and cross-campus access tests for APIs,
jobs, files, caches and reporting.

## 8.3 Permissions

Use explicit permissions, not only role-name checks. Examples:

-   `attendance.mark`
-   `attendance.correct`
-   `results.enter`
-   `results.approve`
-   `fees.confirm_payment`
-   `student.view_sensitive`
-   `guardian.link`
-   `announcement.publish`
-   `opportunity.nominate`
-   `exam.invigilate`
-   `subscription.manage`

Every permission check also respects the role assignment's scope.

## 8.4 API

-   Consistent response and error shapes.
-   Request validation.
-   Pagination.
-   Filtering and sorting.
-   Idempotency for retryable operations.
-   OpenAPI documentation.
-   Correlation IDs.
-   Rate limiting.
-   Safe logging.

## 8.5 Database

-   PostgreSQL.
-   Own `id` primary key on every table; `tenant_id` and `campus_id` as
    foreign keys.
-   Proper foreign keys and constraints, including composite tenant
    keys.
-   Tenant-aware indexes.
-   Money as integer kobo.
-   Transactions for ledger and result workflows.
-   Ledger, allocation, receipt and audit tables are append-only, and
    database privileges enforce it.
-   Migrations under version control.
-   Seed scripts for demo data.
-   Avoid storing derived values unnecessarily. Where they are
    materialised, define refresh and reconciliation behaviour.

## 8.6 Background work

Use background jobs for bulk notifications, imports, report generation,
billable-count snapshots, ledger reconciliation and scheduled
reminders. Jobs must be idempotent, retryable, observable and carry a
verified tenant context. External providers must not block core
operations.

## 8.7 Testing

Required:

-   Unit tests for business rules.
-   Integration tests for module/database behaviour.
-   API permission tests, including campus scope.
-   Cross-tenant isolation tests.
-   Age-gate tests proving no session can be created for anyone under
    18 (activation initiation, reveal and redemption, bulk activation,
    DOB corrections); that bulk activation never exposes codes together;
    and that a Student ID cannot link a parent to a child.
-   Guardian lifecycle tests: when a guardian's last child leaves, no
    general messages; only `post_enrolment_allowed` ones.
-   Examination tests: timing properties, auto-submit, review window,
    closure, and refusal of every `/v1/cbt` endpoint after closure
    (blueprint doc 14 §9).
-   Messaging tests: fair-use thresholds; critical messages never
    blocked.
-   Capacity validation against the planning assumptions (blueprint doc
    10 §6). These targets are assumptions, not validated requirements.
    Do not add distributed infrastructure unless a measured trigger
    requires it.
-   Identity-linking tests: same verified person resolves to one user;
    unverified identities never auto-link.
-   Ledger invariant tests: every entry balances; balances rebuild from
    the journal; update and delete are rejected; retries do not
    double-post.
-   Subscription tests: snapshot counts; restrictions never block
    attendance, roll calls, emergency notices or data export.
-   End-to-end tests for the mandatory demo scenarios.
-   Accessibility checks for major workflows.
-   Mobile testing on common Android screen sizes.
-   Tests for notification and payment state transitions.
-   Tests for grading and mock score calculations.

# 9. Suggested repository structure

Use the repository layout and boundary rules in
`docs/blueprint/09-repository-structure.md`:

-   A pnpm + Turborepo monorepo.
-   `apps/api` builds both the `api` and `worker` processes.
-   Shared `contracts`, `api-client`, `domain-shared`, `capabilities`,
    `permissions`, `ui-web`, `design-tokens`, `i18n` and `config`
    packages.

Module boundaries are enforced by lint rules. Do not create a package
merely to satisfy the layout. Keep the workspace lean.

# 10. Build sequence

Follow `docs/blueprint/12-implementation-roadmap.md` exactly.

**Phase 0:**

-   Run the technical spikes in `docs/blueprint/15-technical-spikes.md`
    before full implementation.
-   Spike code is throwaway. Each spike ends in an ADR with
    measurements.

**Phase 1** is ten **sequential** milestones. Build one at a time,
never all modules at once. Each must deliver a working end-to-end
workflow and meet its acceptance criteria, required tests and
completion conditions.

| Milestone | Scope |
|---|---|
| M1 | Walking skeleton and kernel |
| M2 | Identity and age gate |
| M3 | Access control and school structure |
| M4 | People and imports |
| M5 | Attendance |
| M6 | Notifications (with messaging cost controls), assignments, announcements |
| M7 | Grading and report cards |
| M8 | Fees and ledger |
| M9 | Adult-student accounts (individual and bulk activation, dashboard) |
| M10 | Platform, subscription and pilot readiness (including capacity validation) |

**Later phases:**

-   **Phase 2 (P1), M11–M16:** extended communication and staff;
    admissions and timetable; student development; boarding; CBT and
    ExamPrep (doc 14); subscription automation and record transfers.
-   **Phase 3 (P2), M17–M19:** Opportunity Network, verified organisers,
    advanced analytics, AI assistant (only after permission and data
    foundations are proven), early-warning insights, multi-campus
    analytics.
-   **Phase 4 (Later), M20–M24:** library, inventory, transport, advanced
    cross-campus operations, local-network CBT.

Do not build every module superficially at once. Finish coherent
end-to-end workflows.

# 11. Definition of done

A feature is done only when:

-   The workflow is implemented end to end.
-   Permissions, including campus scope, are enforced on the backend.
-   Tenant isolation is tested.
-   Input validation and error handling exist.
-   Loading, empty and failure states are designed.
-   Audit requirements are implemented.
-   Tests cover critical business rules.
-   Demo data and interactions are coherent, and its capability label
    is updated.
-   Documentation is updated.
-   The feature works on its intended devices.
-   It does not break unrelated core modules.

# 12. How to work with the product owner

Be candid. Challenge assumptions when evidence or engineering reality
suggests a better approach. Do not flatter the product owner or agree
automatically.

When proposing a feature:

1.  State the user problem.
2.  Explain the workflow.
3.  Identify affected roles.
4.  Identify data and permission implications.
5.  Identify operational and Nigerian-market constraints.
6.  Define the smallest valuable implementation.
7.  Define acceptance criteria.
8.  Identify what belongs in a later phase. Later is not removed.

When a decision is uncertain, state the uncertainty and propose a
validation method. Do not fabricate regulatory facts, examination
requirements, market statistics, provider capabilities, prices or
customer outcomes. Open questions are listed in PRD §14.3.

Prioritise a product that Nigerian school staff and parents genuinely
enjoy using over a product that merely looks impressive in a prototype.

**Build a system that helps schools recognise, nurture and prepare
children for life --- not merely prepare them to pass examinations.**
