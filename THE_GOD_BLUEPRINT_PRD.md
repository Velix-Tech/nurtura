# NURTURA

## Product Requirements Document & Technical Architecture

### A human-centred School Operating System for Nigerian schools

**Document status:** Foundational product blueprint --- Draft 2.2,
the product-owner-approved direction for development (incorporates all
product-owner decisions of 25 November 2026, including the finalisation
decisions; change log in `docs/blueprint/CHANGELOG.md`). It remains a
living document, updated as pilot evidence arrives.\
**Date:** 25 November 2026\
**Market focus:** Nigeria, with an architecture that can support
expansion\
**Working product name:** Nurtura (current working brand; not yet legally
or commercially cleared)\
**Internal document codename:** The GOD Blueprint\
**Product category:** Multi-tenant, multi-campus School Management SaaS
/ School Operating System

### Key decisions in Drafts 2.0 and 2.1

| Topic | Decision | Where |
|---|---|---|
| Product scope | The full vision (P0, P1, P2 and Later) is in scope. Priority labels set implementation order only. | §0, §3, §4, §11 |
| Demonstration environment | Shows the full vision, with every capability labelled Functional, Simulated or Planned. | §10.3 |
| Multi-campus | Supported from day one. `tenant_id`, `campus_id` and each record's own `id` are distinct. | §4.1, §7.5 |
| Students under 18 | No access and no credentials. Parents and guardians are the children's digital representatives and account holders. | §2.2, §4.3, §4.17 |
| Adult students (2.2) | At 18, school management activates the account individually or in bulk with one-time codes. The adult sees their own dashboard, including fees. Parents keep notifications and consent responsibilities. | §4.17 |
| Parent communications (2.2) | General school messages go only to guardians with at least one actively enrolled child; specific, still-relevant messages continue after a child leaves. | §4.7 |
| Examinations (2.1, 2.2) | In school only, supervised, server-timed. The review window opens only after the whole sitting closes; access ends permanently when it expires. | §4.13 |
| Subscription | The school pays Nurtura per student and per staff member, per term. | §4.16 |
| Messaging costs (2.1) | Included in the school's subscription on all supported channels, protected by fair-use and cost controls. | §4.16 |
| Capacity (2.1) | Capacity figures are planning assumptions to validate, not market facts. | §5.4 |
| Fee ledger | Append-only, double-entry journal with allocations. | §7.9 |
| Authentication | 18+ only, with an age check on every authentication: Google, email + password, phone + password, resolving to one identity. | §4.17 |
| Name | Nurtura, used throughout. | All |

------------------------------------------------------------------------

# 0. Executive summary

Nurtura is a comprehensive, human-centred school operating system for
Nigerian nursery, primary and secondary schools. It should reduce
administrative burden, improve school visibility and accountability,
strengthen communication between schools and families, support teaching
and learning, recognise the different strengths of children, and connect
students to safe, consent-based opportunities beyond the classroom.

This is not merely a digital register, fee tracker or report-card
generator. It is an operational platform that connects the people and
workflows surrounding a school.

The product's central philosophy:

> **Help schools recognise, nurture and prepare children for life, not
> merely prepare them to pass examinations.**

Technology should make teachers' work faster and better without
displacing valuable teacher-parent-student relationships. Academic
performance matters, but it is not the only dimension of a child's
development. The product must encourage improvement without labelling,
humiliating or limiting children.

The initial market is Nigerian private schools, especially combined
nursery, primary and secondary schools. The platform must reflect local
realities: bank transfers directly into school accounts, manual bursar
confirmation, paper-based workflows that coexist with digital processes,
variable internet connectivity, varied digital literacy, configurable
class naming, and the different capabilities of schools.

**Scope versus implementation order.** Nurtura's product scope is the
complete vision in this document. Every capability labelled P0, P1, P2
or Later is part of the product. Priority labels decide *when* a
capability is built, not *whether* it belongs. We are phasing
implementation, not reducing scope: no feature is removed or
permanently excluded to make a release smaller.

The architecture, domain boundaries and data model are designed for the
full scope from the start, so later capabilities slot in without
redesign. Foundations that later features depend on (multi-campus
scoping, consent records, the append-only ledger, the adult-only
identity model) are built in Phase 1 even when the user-facing feature
comes later. Each phase still finishes complete end-to-end workflows
rather than many shallow screens. A modular monolith is preferred over
premature microservices.

**Key decisions that shape the whole document:**

-   **Multi-campus from day one.** A school organisation (tenant) has
    one or more campuses; growing from one campus to several needs no
    redesign (§7.5).
-   **No access for anyone under 18.** Students under 18 cannot sign in
    to Nurtura. Parents and guardians are their children's digital
    representatives and account holders: all communication about a
    child goes to them. No credentials exist for anyone under 18. At
    18, school management can activate the student's own account, and
    parents keep their notifications and consent role while the child
    is enrolled (§4.3, §4.17).
-   **Only adults sign in.** Google Sign-In, email + password and
    phone + password all resolve to one user identity. Every
    authentication checks age (§4.17).
-   **Examinations happen in school, under supervision**, with
    server-controlled timing and a limited review window. Nurtura is
    not a home-revision platform (§4.13).
-   **Schools pay Nurtura a subscription** per enrolled student and
    staff member per term. It **includes messaging costs** (SMS,
    WhatsApp and other channels). School fees are never routed through
    Nurtura (§4.16).
-   **The fee ledger is append-only and double-entry**, so every
    balance can be reconstructed (§7.9).
-   **The demonstration environment shows the full vision honestly**:
    each capability is labelled Functional, Simulated or Planned
    (§10.3).

------------------------------------------------------------------------

# 1. Vision, mission and product principles

## 1.1 Vision

Become a trusted digital operating layer for schools: a platform that
makes school operations clearer, teaching less administratively
burdensome, parent engagement more informed, student development more
visible, and educational opportunities more accessible.

## 1.2 Mission

Solve practical problems that exist in education by giving school
owners, managers, teachers, students and parents useful systems that
reduce friction and improve the quality of school life. By helping
schools nurture capable, responsible and well-rounded young people, the
platform contributes to society.

## 1.3 Founding principles

1.  **Human-centred education:** Technology strengthens human
    relationships; it does not replace meaningful teacher-parent-student
    interaction.
2.  **Every child has potential:** Academic results are important but do
    not define the entirety of a child's ability or future.
3.  **Teachers are empowered, not replaced:** Reduce repetitive
    administration so teachers can focus more on teaching, mentoring,
    observing and supporting children.
4.  **Education extends beyond examinations:** Make room for sports,
    creativity, practical skills, leadership, service, innovation and
    other strengths.
5.  **Responsible technology:** Protect children's data, safeguard
    minors, enforce consent and permissions, and make AI accountable.
    Children under 18 never use Nurtura independently: their parents
    and guardians act for them.
6.  **Local-first product thinking:** Design for Nigerian school
    workflows and infrastructure rather than importing assumptions that
    may not work locally.
7.  **Operational simplicity:** Keep common tasks quick, predictable and
    understandable to users with varying digital skills.
8.  **Progress over labels:** Records should help identify support needs
    and growth, not permanently classify children.
9.  **Accountability with evidence:** Important changes and actions must
    be attributable and auditable.
10. **Practical value before novelty:** A feature is valuable when it
    solves a real problem, not simply because it uses AI or advanced
    technology.

## 1.4 Product quality principles

-   DRY: avoid duplicated business rules and repeated implementation.
-   KISS: prefer the simplest design that reliably solves the problem.
-   Clean architecture: clear boundaries, understandable modules and
    explicit dependencies.
-   Maintainability: consistent conventions, tests, documentation and
    low cognitive overhead.
-   Scalability: design for growth without introducing complexity before
    it is justified.
-   Loose coupling: modules communicate through stable contracts and
    events where appropriate.
-   Fault isolation: failure of an optional integration or subsystem
    should not take down core school operations.
-   Security by design: tenant isolation, least privilege, auditability
    and secure defaults.
-   Accessibility and usability: usable on common Nigerian devices and
    network conditions.

------------------------------------------------------------------------

# 2. Market and target users

## 2.1 Initial market

Initial target: Nigerian private nursery, primary and secondary schools,
especially schools combining more than one section, operating several
class arms, or running (or planning) more than one campus. The product should be configurable enough to support a range
of school sizes and operating models.

Do not initially assume that every school has: - A dedicated IT
department. - Reliable high-speed internet. - A computer for every
teacher. - A parent population that uses mobile applications. -
Electronic payment integration. - A standardised grading system or class
naming convention.

## 2.2 Primary personas

### Proprietor / Owner

Needs visibility into school performance, operations, finances, staffing
and risks without having to chase multiple people for updates. Sees
school-wide figures and can drill into each campus. Usually the person
responsible for the school's Nurtura subscription.

### Principal / Headteacher / Vice Principal

Coordinates academic delivery, staff responsibilities, attendance,
results, school announcements and day-to-day operations. In a
multi-campus school this role is often scoped to one campus.

### School Administrator

Manages admissions, student records, class allocations, documents,
school configuration and administrative workflows.

### Bursar / Accountant

Manages fee structures, student balances, payment evidence, bank
confirmation, receipts, arrears and financial reporting.

### Teacher / Class Teacher / Subject Teacher

Needs quick access to assigned classes, attendance, assignments, lesson
plans, assessments, results and parent communication.

### Parent / Guardian

Needs reliable information about their own child or wards: attendance,
assignments, results, fees, announcements, activities and relevant
teacher communication. One account covers every linked child: a parent
with three children in the same school (or across campuses, or across
two schools that both use Nurtura) reaches all of them from one login.
The parent or guardian is the child's digital representative until
adulthood: they receive all communication about the child, acknowledge
assignments, give consent, and view results, attendance and fees. While
the child is enrolled their access, notifications and consent role
continue after the child turns 18 (§4.17). General school
communications stop when their last child leaves the school (§4.7).

### Student / Pupil (no independent access under 18)

Students are the people Nurtura exists to serve, but **students under
18 do not use Nurtura independently.** There is no student portal,
student dashboard or student sign-in for minors. A four-year-old in
Nursery 1 has no reason to use a school application, and neither does
a teenager in SS2: both benefit through their parents, teachers and
school. Authorised staff manage each student's record. Linked parents
and guardians see and act on information about their own children.

The only time a student uses a screen in Nurtura directly is a
staff-supervised CBT or ExamPrep sitting in school (§4.13). That is not
a login: the sitting is started and controlled by the invigilator.

### Adult student (18+, after account activation)

When a student turns 18, school management can activate an account for
them after Nurtura verifies the age (§4.17). The adult then sees their
own permitted dashboard: results, attendance, assignments,
announcements and fees. Parents keep their notifications and consent
responsibilities.

### Boarding House Staff

Needs structured roll calls, approved leave and movement records, return
confirmation and escalation workflows.

### Platform Support Agent

Needs to receive, triage, investigate and resolve school support
requests without unrestricted access to student information.

### Opportunity Organiser

A verified external organisation that can publish approved competitions,
scholarships, mentorship or development opportunities. It never
communicates with students through Nurtura and never sees student
contact details. All communication goes through authorised school
staff and parents or guardians.

## 2.3 Platform-level roles

Nurtura's own staff hold platform roles: Platform Support Agent,
Platform Administrator, Opportunity Moderator and Platform Billing
Administrator (manages school subscriptions, §4.16).

Platform staff and school staff are separate trust domains. Platform
support access must be limited, reasoned, logged and preferably
time-bound. A platform administrator must not casually browse tenant
data.

------------------------------------------------------------------------

# 3. Product scope and domain map

The product is a unified platform with role-specific workspaces, not a
collection of disconnected apps. Everything in this section is in
scope. Section 11 sets the order in which it is built.

## 3.1 Core school operating system

-   School onboarding and configuration.
-   Multi-tenant organisation management.
-   Multi-campus management (school-wide and campus-specific
    operations).
-   Adult identity, registration and authentication.
-   Academic sessions and terms.
-   School sections, levels, classes and arms.
-   Student information.
-   Staff and teacher records.
-   Admissions and enrolment.
-   Attendance.
-   Timetable and scheduling.
-   Fees and payment records.
-   Documents and records archive.
-   Audit logs and permissions.

## 3.2 Learning and assessment

-   Subjects and teacher allocations.
-   Lesson plans and lesson notes.
-   Assignments and homework.
-   Continuous assessment.
-   Examination scheduling and score entry.
-   Configurable grading schemes.
-   Report cards.
-   Academic analytics.
-   CBT examinations.
-   WAEC, NECO and JAMB preparation / mock examinations.

## 3.3 Communication and engagement

-   School-wide announcements.
-   Class-specific announcements.
-   Parent-teacher conversations.
-   Staff announcements and internal communications.
-   PTA and meeting management.
-   Notifications across in-app, push, email, SMS and WhatsApp providers
    where available and consented.
-   Complaint, suggestion and escalation workflows.
-   Platform support centre.

## 3.4 Student development

-   Multidimensional student development profile.
-   Teacher observations.
-   Talent and interest categories.
-   Student achievements and recognition.
-   Extracurricular activities.
-   Sports and creative participation.
-   Student portfolio, subject to consent and privacy settings.

## 3.5 Student Opportunity Network

-   Competitions.
-   Scholarships.
-   Sports opportunities.
-   STEM and innovation programmes.
-   Arts, music, cooking, debate, writing and public-speaking
    opportunities.
-   Mentorship and development programmes.
-   Geographic targeting.
-   School nominations and parental consent.
-   Verified organisers and safeguarding workflows.
-   Outcome and achievement records.

## 3.6 Intelligence layer

-   Role-aware school assistant.
-   School performance insights.
-   Academic early-warning indicators.
-   Financial and operational summaries.
-   Natural-language querying of authorised school information.
-   AI-assisted drafting and summarisation with human review.

## 3.7 Ecosystem extensions (in scope, built in Phase 4)

-   Library management.
-   Inventory and assets.
-   Transport and bus operations.
-   Advanced cross-campus operations (shared resources, inter-campus
    staff rotation). Basic multi-campus support is foundational and
    is built in Phase 1.
-   Local-network examination deployment.
-   Dedicated desktop examination client if justified.
-   Advanced institutional quality and improvement plans.

## 3.8 Platform business

-   School subscription management and per-head, per-term billing
    (§4.16).
-   Platform operations console (§6.4).

------------------------------------------------------------------------

# 4. Functional requirements

Priority labels set **implementation order**, not scope. Every labelled
capability is part of Nurtura.

-   **P0:** built in Phase 1, the first operational release.
-   **P1:** built in Phase 2.
-   **P2:** built in Phase 3.
-   **Later:** built in Phase 4.

Where a capability is split across phases (for example "P0 core, P1
extended"), the section states exactly which parts belong to which
phase. Data structures that a later phase needs are designed in Phase 1
so that no later phase forces a redesign.

## 4.1 Tenant and school onboarding --- P0

A tenant represents a school organisation. Every tenant contains one or
more campuses. A single-campus school has exactly one campus, created
automatically at onboarding, and the interface hides campus choices
until a second campus exists. Adding a campus later is a configuration
task, not a migration.

Requirements: - Create and configure a school organisation. - Create,
rename and deactivate campuses (each with its own address, contact
details and optional branding). - Capture
school identity, contact details, address, timezone and branding. -
Set up the school's Nurtura subscription record (a trial or pilot
status is allowed; §4.16). -
Configure academic calendar, sessions and terms. - Configure school
sections and class structures. - Invite staff and assign roles. - Import
students and staff through validated CSV/XLSX templates. - Preview
import errors before committing. - Detect likely duplicates. - Provide
guided onboarding and migration assistance. - Support a demo/sandbox
environment with clearly marked sample data. - Support suspension and
offboarding policies without accidental data loss.

Tenant and campus resolution must be performed server-side. Never trust
a tenant or campus ID supplied by the browser without validating the
authenticated user's membership and the scope of their role.

## 4.2 Academic structure and class naming --- P0

**Default academic calendar (Nigeria).** A school year is one **academic
session** (for example 2026/2027) that starts in **September** and runs
to July. It is divided into three terms, each usually with a mid-term
break:

-   **First Term:** September to December.
-   **Second Term:** January to March/April.
-   **Third Term:** April/May to July.

At the end of Third Term, students who meet the school's promotion
criteria are **promoted to the next class** (for example Nursery 1 →
Nursery 2, Primary 6 → JSS 1, JSS 3 → SSS 1). SSS 3 students graduate
after their final examinations (WAEC/NECO).

The default class ladder, which most Nigerian private schools use, is:
Creche → Nursery 1, 2, 3 → Primary 1 to 6 → JSS 1, 2, 3 → SSS 1, 2, 3.
Each level comes with a default subject list (broadly following the
NERDC curricula) that the school can change per class. Senior
secondary classes belong to a stream (Science, Arts or Commercial),
which sets their elective subjects. The calendar then resets to a new session in
September. Exact term dates, breaks, promotion criteria and the class
ladder are configured by each school. Students who are not promoted
repeat the class, and every student's history in their previous class
is kept.

Do not hardcode Nursery 1, Primary 1, JSS 1 or SSS 1 as the only valid
classes.

Support: - School section: Creche, Nursery, Primary, Junior Secondary,
Senior Secondary, or custom section. - Academic level: Creche, Nursery 1,
Primary 1, JSS 1, SSS 1, or a school-defined label. - Senior secondary
stream: Science, Arts, Commercial, or school-defined. - Class arm: A, B, C, D, or any
configured identifier. - Optional display name: e.g. "Primary 1A --
Excellent". - Optional classroom/house label: Sunshine, Stars, Emerald,
Wisdom, Diamond, etc. - School-defined ordering and progression. -
Academic-year-specific class groupings. - Promotion, repetition,
graduation, transfer and withdrawal workflows. - Different structures
for different campuses if required (sections, levels and class groups
belong to a campus). - Transfer of a student between campuses of the
same school without creating a new student record.

Store stable IDs and structured fields separately from display labels. A
class name change must not break historical records. A class group
should be scoped to an academic session where appropriate.

Example: - Section: Primary - Level: Primary 1 - Arm: A - Display name:
Primary 1A -- Excellent - Academic session: 2026/2027

## 4.3 Student information management --- P0

Each student has a durable identity and a continuous academic history
across sessions and campuses.

### Students under 18: managed by the school, represented by parents

Students under 18 have no independent access to Nurtura: no portal, no
dashboard and no sign-in. Authorised school staff manage the student
record. Parents and guardians, as adult users, act for their children
and receive all communication about them. No student account or
credential exists until school management activates one at 18 (§4.17).

Onboarding a student:

1.  An authorised administrator creates the student record, or imports
    it (§4.1).
2.  Nurtura generates a unique **Nurtura Student ID** for the student.
3.  The student is enrolled in the right campus, academic session,
    class and arm.
4.  Each parent or guardian is registered as an adult user, or invited
    to register (§4.17).
5.  An authorised staff member links the guardian to the student
    record, with the relationship (mother, father, guardian, sponsor)
    and the guardian's permissions (for example whether they may view
    fees, give consent or collect the child).
6.  The parent can then see information and take actions only for the
    children legitimately linked to their account.

**Nurtura Student ID rules:**

-   It is separate from the database primary key (`id`) and from the
    school's own admission number, which schools format in many
    different ways and may keep.
-   It is unique within the tenant, never reused, and keeps its value
    through promotions, campus transfers and name changes.
-   It is printable (on ID cards, exam slips and report cards) and is
    used to match records reliably, for example during imports and
    exam sittings.
-   **It is not a credential.** Knowing a Student ID grants nothing.
    A parent cannot link themselves to a child by entering a Student
    ID; only school-controlled linking (step 5) or accepting an
    invitation sent to the guardian contact the school already holds
    creates a link.

The age gate and adult-student activation at 18 are specified in §4.17.

If a student moves to another school that also uses Nurtura, the new
school creates a new record in its own tenant. Records are never shared
across tenants automatically. Any transfer of records between schools
needs an explicit, consented, audited process, to be designed in Phase 2.

Profile fields may include: - Nurtura Student ID and school admission number. - Legal and
preferred names. - Photograph, where collected and appropriately
protected. - Date of birth. - Admission date and status. -
Parent/guardian relationships. - Emergency contacts. - Current and
historical class enrolments. - Attendance history. - Assessment and
examination results. - Fee ledger and payment records. - Documents and
transfer records. - Approved medical or support information, with strict
access control. - Development observations and achievements, with
visibility controls.

Requirements: - A parent can have multiple linked children, reachable
from one account. - A child may have multiple authorised guardians
according to school policy. - Guardian links are created, changed and
removed only by authorised staff, and every change is audited. -
Student promotion must preserve prior academic records. - Transfers
between arms/classes must retain history. - Duplicate detection and
controlled merge process. - Student record changes must be auditable. -
Sensitive fields must be minimised and permission-restricted.

## 4.4 Staff and teacher management --- P0 core, P1 extended

**P0 core (Phase 1):**

-   Staff profile and employment information.
-   Roles, departments and reporting lines.
-   Campus assignment (a staff member may work at more than one
    campus).
-   Class and subject allocations. **A teacher can be assigned more
    than one class:** for example class teacher (form teacher) of one
    class and subject teacher in several others. The class teacher takes
    the daily register; subject teachers enter scores and set work for
    their subjects in each class they teach.
-   Historical role and allocation changes.
-   Staff announcements (§4.7).

**P1 extended (Phase 2):**

-   Staff attendance.
-   Leave requests and approvals.
-   Teaching workload overview.
-   Outstanding lesson plan or result submissions.
-   Meeting notices.
-   Performance review records with human oversight.

Payroll is not in scope until it is explicitly decided (§14).

Do not reduce teachers to simplistic productivity scores. Operational
metrics should support management, not encourage harmful surveillance or
penalise legitimate student-support work.

## 4.5 Attendance --- P0

### Classroom attendance

-   Daily class register.
-   Subject-period attendance as an optional configuration.
-   Present, absent, late, excused and other school-defined statuses.
-   Attendance notes and authorised reasons.
-   Bulk marking and quick correction.
-   Parent notification based on school policy.
-   Attendance summaries by student, class, arm, section, campus and
    period.
-   Repeated absence indicators.
-   Late arrival tracking.

### Attendance accountability and auditability

Every attendance entry must capture: - Student. - Attendance status. -
Register/session. - Date and relevant period. - Recorded timestamp. -
Staff member who recorded it. - Modification timestamp and actor. -
Reason for correction. - Original and updated values in the audit
history.

A recorded roll call is evidence that a check was performed at a
particular time. It is not proof that the student remained on campus
afterwards. The platform must never imply continuous physical
supervision when it only has point-in-time attendance data.

The application records staff-entered information; school personnel
remain responsible for the physical accuracy of the roll call and
student supervision. The platform should make inaccurate or unauthorised
changes traceable.

### Boarding-house attendance --- P1

-   Morning, evening and night roll calls.
-   House/hostel assignment.
-   Housemaster/housemistress verification.
-   Missing student escalation.
-   Leave request and approval.
-   Approved collection and outing records.
-   Expected and actual return times.
-   Parent/guardian notifications as configured.
-   Movement history and audit trail.

A roll call is a time-bound record, not a guarantee that a student
cannot leave later. Schools must maintain physical safeguarding
procedures.

## 4.6 Assignments and homework --- P0

This is a flagship teacher-efficiency workflow.

A teacher should: 1. Select assigned class/arm and subject. 2. Enter
assignment title and instructions. 3. Specify book/material, chapter or
page numbers. 4. Set issue date and submission deadline. 5. Attach a
file or image where useful. 6. Choose recipients and notification
channels. 7. Preview the parent notification. 8. Broadcast. 9. Track
delivery/acknowledgement where the channel supports it. 10. Record
submission status and feedback.

Example: - Class: Nursery 1A -- Sunshine. - Subject: Phonics. - Task:
Complete pages 12 and 13 of the phonics workbook. - Instructions:
Identify letters A--E and practise writing each five times. - Due date:
Friday. - Parent message: "Your child has been given a Phonics
assignment. Please assist them with pages 12 and 13 of the Phonics
Workbook. Submission date: Friday."

Support: - Individual assignments. - Class/arm broadcast. -
Differentiated assignments for selected students. - Reminders before due
date. - Outstanding submission list. - Teacher notes and feedback. -
Parent acknowledgement as optional. - Submission by physical classroom
hand-in, or a photo or file uploaded by the parent or the teacher,
depending on age and school policy (students under 18 have no access
and do not upload directly).

Important distinctions: - Notification sent is not the same as
notification delivered. - Delivered is not the same as parent
acknowledged. - Parent acknowledged is not the same as student
completed. - A parent acknowledgement must not be treated as proof of
learning.

The system supplements verbal communication, homework diaries and
parent-teacher interaction. It must not force every family into app-only
communication.

## 4.7 School announcements --- P0

Support: - School resumption and closure notices. - PTA meetings. - Fee
adjustments. - Examination schedules. - Holiday notices. - Emergency
notices. - Event announcements. - Class-specific notices. - Staff-only
notices. - Management-to-staff communications.

Each announcement should support: - Audience targeting (school-wide,
one or more campuses, section, class/arm, staff only, or guardians of
selected students). - Category and
urgency. - Publication and expiry dates. - Approved channels. -
Attachments. - Delivery and acknowledgement status where available. -
Author and approval history. - Scheduled publication. -
Retraction/correction with audit history.

**Who receives general school communications.** Guardians receive
general school communications only while **at least one of their linked
children is actively enrolled** in the announcement's audience:
announcements, resumption dates, PTA notices, examination schedules,
events and general administrative updates.

-   When a guardian's last child graduates, transfers or leaves, general
    announcements stop automatically.
-   Specific, still-relevant messages about that child continue, for
    example:
    -   WAEC/NECO or final results becoming available
    -   an outstanding fee or administrative matter
    -   a process still to complete
-   Each message type declares whether it may continue after enrolment
    ends. Eligibility is checked when the message is sent (blueprint
    doc 07 §3.2).

PTA and meeting support: - Meeting details and agenda. - Attendance
records. - Decisions and action items. - Approved summary/minutes. -
Optional parent distribution. - Access restrictions for confidential
material.

## 4.8 Parent-teacher communication --- P0 core, P1 extended

The platform is not intended to replace WhatsApp or become a general
social network.

**P0 core (Phase 1):** structured school-related conversations:

-   Parent-to-authorised-teacher conversations (class teacher and the
    child's subject teachers).
-   Parent-to-school administration conversations.
-   Attachments.
-   Conversation history.
-   Safeguarding controls and the ability to report a conversation.

**P1 extended (Phase 2):**

-   Meeting requests.
-   Read/delivery indicators where supported.
-   Escalation to a principal or administrator.
-   Response status and ownership.
-   Configurable communication hours.
-   Communication reporting for school leaders.

Every conversation is between adults: parents/guardians and school
staff. Students are never conversation participants: students under
18 have no access, and adult students do not use messaging in the first
release (open decision in the blueprint). Parents must only access
conversations relating to their
own wards. Staff access must be scoped to their responsibilities.

Teachers and parents must retain the ability to communicate verbally,
meet physically and call one another. Digital communication is an
additional layer, not a replacement.

## 4.9 Fees and payment records --- P0

The platform is not a bank, wallet, payment intermediary or custodian of
school funds. Parents pay directly into the bank account designated by
the school (a campus may have its own account). School fees are
entirely separate from the school's own Nurtura subscription (§4.16).
The ledger behind this workflow is specified in §7.9.

Workflow: 1. School configures fee categories and amounts. 2. System
generates student billing/statement. 3. Parent views amount due and
school-provided bank details. 4. Parent pays directly to the school bank
account. 5. Parent may submit transfer/deposit evidence. 6. Bursar
independently checks the school's bank account. 7. Bursar confirms,
rejects or requests clarification. 8. System records the transaction and
updates the ledger. 9. System generates a receipt.

Requirements: - Termly/session billing. - Fee categories and optional
levies. - Part payments and instalments. - Discounts, scholarships and
waivers. - Arrears and balances. - Payment evidence attachments. -
Manual bank confirmation by authorised bursar. - Receipt numbering and
reprints. - Reversal/adjustment workflow with reason and audit log. -
Cash, transfer, deposit, POS and other school-configured methods. -
Financial summaries by campus, class, session, term and fee category,
plus school-wide totals. - Every balance can be traced to the entries
that produced it. - Bank statement import/reconciliation may be
explored later.

A screenshot or parent-submitted evidence is not proof of payment. Only
an authorised confirmation process updates a payment to confirmed.
Nurtura never stores card details or holds funds for school fees, now or
later.

## 4.10 Assessments, examinations and report cards --- P0

Support: - Continuous assessment components. - Examination components. -
Configurable weightings. - Configurable grading schemes. - Subject-level
and total scores. - School-defined promotion criteria. - Teacher
comments. - Class teacher comments. - Principal/headteacher comments. -
Attendance summary. - Report card generation and distribution. - Result
approval and publication workflow. - Corrections with audit trail. -
Historical comparisons.

Do not assume every school uses the same grading scale, score weighting,
ranking or report-card layout.

### Report cards

Include, where configured: - Student identity and class. - Subjects and
assessment components. - Total scores and grades. - Teacher comments. -
Areas of strength and support. - Attendance. - Behaviour/participation
observations where appropriate. - Previous-period comparison. -
School-specific fields and branding.

Comments should be constructive and specific. Avoid demeaning labels
such as "dull", "stupid" or permanent negative character judgements.

## 4.11 Student achievement and holistic development --- P1

Academic achievement is important but is not the sole measure of a
child's abilities or contribution.

Maintain two complementary dimensions:

### Academic development

-   Subject-level performance.
-   Assessment history.
-   Learning progress.
-   Areas requiring support.
-   Attendance and participation.

### Holistic development and observed strengths

-   Sports and athletics.
-   Arts, music and creativity.
-   Leadership.
-   Communication.
-   Practical and technical skills.
-   Innovation and problem-solving.
-   Community service.
-   Collaboration and responsibility.
-   Other school-defined interests and abilities.

Teachers can create dated observations: - Observation category. -
Context/activity. - Description and evidence. - Suggested next step. -
Visibility settings. - Author and date. - Review/update history.

Observations are not diagnoses or predictions of a child's future. Do
not infer that a child is destined for a profession. Avoid permanent
labels. Children develop and profiles must remain revisable.

### Recognition and scoreboard

Provide configurable categories rather than a single universal
ranking: - Overall academic excellence. - Subject excellence. - Most
improved. - Sports excellence. - Creative excellence. - Leadership. -
Good citizenship. - Consistent attendance. - Practical skills. -
School-defined awards.

Schools may configure eligibility criteria such as score thresholds,
attendance requirements and other policy-based conditions. Criteria must
be transparent and applied consistently. Do not make disciplinary
history an automatic universal disqualifier. Human review should be
available for sensitive decisions.

Recognition should motivate, not humiliate. Avoid publicly exposing
individual children's academic or sensitive information. Public
leaderboards should be opt-in, age-appropriate and school-controlled;
default to private or school-internal visibility.

## 4.12 Student Opportunity Network --- P2, design for it early

A curated opportunity network helps schools discover and participate
in: - Academic competitions. - Cooking and culinary competitions. -
Sports tournaments. - Coding, robotics and STEM events. - Art, music and
cultural events. - Debate and public-speaking competitions. - Essay and
writing competitions. - Entrepreneurship challenges. - Scholarships. -
Mentorship and development programmes. - Holiday programmes and camps.

### Opportunity publishing

An authorised platform administrator or verified organiser can submit: -
Opportunity title and description. - Organiser identity and verification
status. - Category. - Age range and eligibility. - School category. -
Geography (state, LGA, city/radius or national). - Dates, deadline and
venue. - Rules and selection criteria. - Costs or sponsorship details,
clearly disclosed. - Required documents. - Parental consent
requirements. - Safeguarding contact and policies. - Application
instructions.

### School workflow

1.  Eligible school administrators receive an opportunity notice.
2.  School reviews eligibility and legitimacy.
3.  School staff nominate eligible students and inform their parents or
    guardians. Students are not contacted through Nurtura.
4.  Parent/guardian consent is obtained where required.
5.  School submits nominations.
6.  School tracks status and updates.
7.  Outcomes and achievements may be added to student profiles with
    appropriate consent.

No organiser, verified or not, communicates with students through
Nurtura. All communication about an opportunity goes through
authorised school staff and parents or guardians. Organisers receive
only the nomination details the school chooses to submit and the
parent has consented to, never student contact details. Opportunities
must be moderated and open to reporting. Build safeguarding and
verification into the system, not as an afterthought.

### Geographic targeting

Filter by state, LGA, city/radius, school section, age, class and
discipline. A local event should reach relevant schools, while national
opportunities can reach a wider audience.

### Student portfolio

With school and parent/guardian permission, record
verified achievements, projects, competition participation, certificates
and extracurricular experiences. This complements, but does not replace,
official academic credentials.

## 4.13 JAMB, WAEC and NECO preparation --- P1

Create an examination preparation product area (working name: ExamPrep).

### JAMB/UTME mock workflow

-   A teacher or the parent/guardian records the candidate's intended
    institution and course on the student record.
-   System presents the relevant subject combination based on current
    authoritative JAMB requirements.
-   Examination comprises Use of English and the three other selected
    subjects, following the applicable official structure.
-   Timed mock examination.
-   Automatic objective grading.
-   Score by subject.
-   Time spent and accuracy.
-   Topic-level performance where question metadata supports it.
-   Historical comparison across mock attempts.
-   Recommended revision areas.
-   School-level cohort analytics.

Do not hardcode a single subject combination for a course. Maintain
configurable, versioned subject-combination data and verify current
requirements against JAMB's authoritative guidance before each relevant
academic cycle.

### WAEC/NECO preparation

-   Science, arts, commercial and school-defined subject groupings.
-   Configurable subject selection.
-   Objective and theory questions.
-   Timed practice.
-   Topic-based practice.
-   Automatic objective grading.
-   Teacher marking and marking schemes for theory.
-   Performance history and topic analytics.
-   Class and school-level reports.

### Content rights

Use original questions, properly licensed content or content whose use
is lawful. Do not assume past questions can be copied or distributed
without permission. Clearly distinguish an independent preparation/mock
service from official JAMB, WAEC or NECO services. Do not imply
endorsement or affiliation without authorisation.

### Examination modes

-   Traditional: school conducts physical examination; teacher enters
    scores.
-   CBT: students take examination on available devices.
-   Hybrid: school uses both methods.

CBT is optional and must not be a prerequisite for the school management
system.

### Examination philosophy: in school, supervised, time-bound

**All examination and ExamPrep activity takes place within the school
or a designated examination centre, under school supervision.** Nurtura
is not a home-revision application or an unrestricted practice
platform. The approach rests on:

-   discipline
-   examination integrity
-   accountability
-   measurable improvement against meaningful benchmarks

The goal is to help students understand their performance and improve
in later examinations, not to remove accountability.

**Workflow:**

1.  The school schedules an examination or mock examination.
2.  Students take part at the school or designated centre under
    supervision. An invigilator confirms each candidate's identity and
    starts their attempt on a school-enrolled device. Students do not
    sign in.
3.  The examination has a defined start time, duration and closing
    time.
4.  Students answer within the permitted examination period.
5.  When a student's duration expires, the questions are no longer
    accessible. The sitting stays active until it officially closes
    for everyone.
6.  **Only after the whole sitting closes** does the **review
    window** open, in the school environment, so students can inspect
    their performance: where they did well and what needs improvement.
7.  When the review period expires, access ends: the examination page
    closes and the student is logged out.
8.  After that, the student cannot reopen the examination, revisit the
    questions or access the review, from home or anywhere else.

For example, a student who takes a mock JAMB examination at an
examination centre cannot go home and reopen that examination to revise
its questions.

**Required capabilities:**

-   Strict start and end times.
-   **Server-authoritative timing.** The student's device clock is
    never trusted.
-   Supervised sittings controlled by invigilators.
-   Time-based access to questions.
-   An examination duration and a **separately configurable review
    window**.
-   Automatic closure and logout when the review window expires.
-   No access to completed questions or reviews outside the permitted
    period.
-   Controls against bypass attempts.
-   Audit logs for examination access, submissions, timeouts and
    invigilator actions.

**The review window is not permission for home revision.** It opens
only after the whole sitting has closed (decided), so students who
finish early cannot share answers with those still writing.
Examination duration, sitting closure and review expiry are all
enforced on the server. Front-end restrictions alone are
insufficient.

**After closure:** parents (from their own account) and the school see
scores, grades and topic-level analytics, released by the school.
Question content stays with authorised staff.

The technical design is in the blueprint's examination architecture
(`docs/blueprint/14-examination-architecture.md`).

### Technical examination requirements

-   Secure exam session and candidate identity checks appropriate to
    school policy.
-   Autosave and answer persistence.
-   Reconnection handling.
-   Server-authoritative time; the device clock is display only.
-   Question randomisation where configured.
-   Examination audit logs.
-   Configurable navigation rules, and a review window configured
    separately from the examination duration.
-   Local-network/offline mode as a later capability.
-   Potential local exam host/server and managed desktop client after
    validation.

Do not promise that a browser alone can prevent all cheating. Explain
the limits of monitoring and use proportionate, transparent controls.

## 4.14 School intelligence assistant --- P2

An AI assistant must be restricted to approved school-related functions
and user permissions.

Examples: - Proprietor: "Which classes have the highest absenteeism this
term?" - Principal: "Which teachers have not submitted their results?" -
Teacher: "Show students in my class whose attendance is below the school
threshold." - Parent: "What assignments are outstanding for my child?" -
Parent: "What is on my son's timetable tomorrow?"

The assistant serves adult users only. Students do not use it.

Out-of-scope example: - "Who is a better singer between Wizkid and
Davido?"

The assistant should politely explain that it handles school-related
tasks and redirect the user.

### AI architecture and controls

-   Intent/topic classification before expensive generation.
-   Explicit allowlist of supported capabilities.
-   Role and tenant authorisation enforced by backend services.
-   Retrieval only from records the user is authorised to access.
-   No model-generated SQL with unrestricted database privileges.
-   Use typed, allowlisted tools/functions for actions and queries.
-   Human confirmation for consequential actions.
-   Token/request quotas and rate limits.
-   Cache safe, non-sensitive repeated results where appropriate.
-   Usage telemetry and cost monitoring.
-   Prompt-injection protections for retrieved documents and user
    content.
-   Output validation and privacy filtering.
-   Audit trail for sensitive queries/actions.
-   No training on school data without explicit lawful basis and
    contractual safeguards.

The AI is not an access-control system. Backend authorisation must
remain authoritative. AI responses must not fabricate school records or
make unsupported diagnoses about students.

## 4.15 School support centre --- P0 core, P1 extended

**P0 core (Phase 1):** ticket creation with all ticket fields below,
assignment to an agent, status changes, conversation history,
restricted internal notes, and tenant-visible status updates. **P1
extended (Phase 2):** the full internal dashboard (ageing, metrics,
recurring issues, escalation queue) and satisfaction feedback.

Schools can raise: - Technical issues. - Incorrect data reports. -
Onboarding requests. - Feature recommendations. - Complaints. - Security
concerns. - Training requests. - Billing or subscription questions.

Ticket fields: - Reference number. - School/tenant and campus where
relevant. - Category. -
Priority/severity. - Description and attachments. - Reporter. - Assigned
support agent. - Status. - Conversation history. - Response/resolution
timestamps. - Resolution notes. - Reopen and satisfaction feedback.

Internal support dashboard: - New, open, pending and resolved tickets. -
Ageing and overdue tickets. - Response and resolution metrics. -
Recurring issues. - Escalation queue. - Tenant-visible status updates.

Set response targets according to severity. A school-wide outage should
be treated differently from a minor cosmetic request. Do not promise
instant human support unless staffing and operating hours can sustain
it.

## 4.16 School subscription and platform billing --- P0 foundation, P1 automation

Nurtura is a subscription business. **The school is the customer.**
The school pays Nurtura for its enrolled students and staff. Parents
and staff never pay Nurtura themselves.

### Pricing model

-   Per head, per term: a price per enrolled student and a price per
    staff member, for each academic term.
-   **Illustrative only:** ₦100 per student per term and ₦500 per staff
    member per term. These are commercial assumptions, not final
    prices.
-   Prices are versioned configuration (plans and price versions with
    effective dates), never hard-coded, so prices, discounts and
    pilot or promotional terms can change without code changes.

### Capabilities

-   School subscription record and status.
-   Student-based and staff-based billing lines.
-   Term-based subscription periods.
-   Campus-level and school-wide subscription summaries.
-   Subscription invoices, payment records and receipts.
-   Renewal dates and reminders.
-   Grace periods and configurable access restrictions when a
    subscription is overdue.

**P0 foundation (Phase 1):** subscription data model, plans and
prices, billable-count snapshots, invoices, and manual payment
confirmation by a Platform Billing Administrator. A school pays Nurtura
by bank transfer and Nurtura confirms it, mirroring the school-fee
principle. **P1 automation (Phase 2):** online payment through a
payment provider adapter, automated reminders and renewal. Pricing
decisions and payment provider integration must not delay the core
product.

### Billable counts (assumption)

-   A billable student is one with an active enrolment in the term. A
    billable staff member is one with active employment in the term.
    Applicants, alumni, withdrawn-before-snapshot students and
    deactivated staff are not billable. Parents are never billable.
-   Counts are taken as a **snapshot** on a configurable date after
    term start (for example day 14), per campus, and stored with the
    list of records counted. A school can see exactly who it was billed
    for.
-   Students added after the snapshot are billed through a true-up on
    the next invoice, or ignored, according to the plan configuration.
-   **Subscription term = the school's configured academic term.**
    Schools set their own term dates, so billing follows the tenant's
    calendar, not a fixed national calendar.
-   *Implication:* billing depends on accurate enrolment and staff
    status. That gives schools a reason to keep records current, but it
    also means disputed counts must be easy to inspect and correct.

### Overdue subscriptions: warnings, then restrictions

1.  **Warnings to school management.** When a subscription becomes
    overdue, the subscription owner and school management are warned
    (in-app notice plus email, and possibly a call from a Nurtura
    representative). Which channels are used is still to be decided
    (§14.3). Every warning and representative contact is logged in the
    platform console.
2.  **Grace period** (configurable): full service continues while
    warnings are sent.
3.  **Restricted:** if the subscription is still unpaid after the
    grace period, the school is restricted from performing some
    activities. The restricted list is configurable. Likely
    candidates: SMS/WhatsApp broadcasts, the AI assistant, ExamPrep,
    new bulk imports, and creating new terms or invoices.

Recommended limit on restrictions: never restrict attendance, boarding
roll calls or emergency announcements, because these protect children.

### The school's data is the school's property

The school owns the data it created or holds in Nurtura; Nurtura
processes it on the school's behalf. Non-payment can restrict
*activities*, but never the school's access to its own data:

-   Data is never deleted, hidden or held back because a subscription
    is overdue.
-   At every stage, including restriction and after cancellation, the
    school can view and export all the data it created or held while
    its subscription was active.
-   After cancellation, data is kept for a defined retention period so
    the school can export it, then deleted or returned under the
    subscription agreement and the Nigeria Data Protection Act. The
    retention period is still to be decided (§14.3).

### Separation from school fees

Platform billing is a separate module (Platform Billing & Subscriptions)
with its own data. It never touches school fee money or the school fee
ledger. It follows the same append-only ledger principles (§7.9).

### Messaging is included in the subscription

The school's Nurtura subscription **covers the cost of messaging and
notifications** on every channel Nurtura supports: SMS, WhatsApp,
email, push, in-app, and sign-in and recovery codes. Schools are not
billed separately for messaging, and parents and staff never pay for
messages.

To protect Nurtura from excessive messaging costs without weakening
communication:

-   **Cheapest effective channel first:** in-app, push and WhatsApp
    before SMS for routine messages. Critical messages use every
    configured channel.
-   **A fair-use messaging allowance per plan**, scaled by enrolled
    students and shown to the school. Exact allowances are set with the
    final prices from measured costs.
-   **Soft limits:**
    -   At 80% of the allowance, the school and Nurtura are alerted.
    -   Above the allowance, non-critical messages move to free
        channels.
    -   **Critical messages are never blocked:** emergency notices,
        absence alerts, sign-in codes, safeguarding.
    -   Persistent overuse leads to a plan-tier conversation, not a
        per-message bill.
-   **Abuse prevention:** broadcast permissions and optional approval,
    send-rate caps, duplicate suppression, and one-time-code fraud
    controls.
-   **Monitoring** of cost per school and per channel, with anomaly
    alerts.
-   **Plan tiers** may differ by messaging allowance and premium
    features. Every tier includes critical messaging.

### Open commercial points

-   VAT and invoicing obligations on subscription invoices, which need
    professional tax advice.
-   Final prices, minimum charges, pilot terms, plan tiers and fair-use
    messaging allowances.

## 4.17 Identity, registration and authentication (18+ only) --- P0

Only people aged 18 or over can sign in to Nurtura:

-   school staff
-   parents and guardians
-   verified organiser representatives
-   adult students after account activation at 18

**Students under 18 cannot sign in.** There is no student portal,
student dashboard or student sign-in path for minors. Nurtura's own
platform staff sign in through a separate company identity realm,
never as school users (§2.3; technical blueprint, doc 05 §8).

### Sign-in methods

-   Google Sign-In.
-   Email address + password.
-   Phone number + password.

### One person, one identity

A person has one **User**, which can hold several **sign-in methods**
(AuthIdentity records). Signing in with Google first and later with an
email address or phone number must reach the same user, not create a
duplicate.

-   Email addresses are normalised and phone numbers stored in E.164
    format (+234...). A verified email or phone number belongs to at
    most one user.
-   A sign-in method can be linked to an existing user only when
    ownership is proven: a verified email (link or code), a verified
    phone (one-time code), or a Google account whose email Google
    reports as verified.
-   **Automatic linking happens only when both sides are verified.** If
    a Google email matches an existing user whose email is verified,
    the Google identity is attached to that user. If the existing email
    is unverified, the person must first sign in with the existing
    method and link Google from settings. This prevents someone taking
    over an account by registering the victim's address.
-   Two existing accounts are never merged automatically. Merging is an
    audited support procedure.
-   One user can hold memberships in several schools and campuses, with
    different roles: for example a teacher at one school who is a
    parent at another. After sign-in the user chooses a school
    context, and the server verifies membership on every request.

### Registration

Registration captures:

-   Full name.
-   Email address and/or phone number, at least one of them verified.
-   Password (not required for Google-only sign-in).
-   Other necessary profile information, kept to the minimum.
-   A declaration that the user is 18 years or older.
-   Acceptance of the Terms of Service and Privacy Policy.

The age declaration and acceptance are stored with the document
versions, timestamp and channel, and are shown again when the documents
change.

**How users arrive:**

-   **Staff** are invited by an authorised school user to an email
    address or phone number, accept the invitation and register.
-   **Parents and guardians** are invited to the contact details on the
    guardian record. Accepting the invitation links them to the
    children the school has linked to that guardian record. A parent
    who registers without an invitation gets an account with **no
    access to any student** until the school links them.
-   **Organiser representatives** register, then go through organiser
    verification (§4.12).

### Account security

-   Strong password hashing (for example Argon2id), checks against
    known-breached passwords and sensible length rules.
-   Rate limiting and progressive delays on sign-in, one-time-code and
    recovery endpoints.
-   Short-lived access tokens with rotating refresh tokens. Users can
    see their active sessions and devices and sign them out.
    Resetting a password revokes all sessions.
-   Account recovery only through a verified channel. Notify all
    verified channels on sign-in from a new device and on any change to
    credentials or contact details.
-   MFA required for privileged roles (proprietor, principal,
    administrator, bursar, platform staff), introduced by policy.
-   **Phone and SIM-swap risk:** phone + password needs SMS one-time
    codes for verification and recovery. That depends on an SMS
    provider, costs money per message, and is exposed to SIM-swap
    fraud. For privileged roles, phone-based recovery alone must not
    bypass MFA.

### Age check on every authentication

Every sign-in, token refresh and session validation checks age, and
access is denied to anyone under 18:

-   **Adults (staff, parents, organisers):** the 18+ declaration made at
    registration. Nurtura cannot independently verify an adult's age.
    If credible information shows an account holder is under 18, the
    account is suspended under a documented procedure.
-   **Adult students:** the date of birth recorded and attested by the
    school, re-checked on every request. If the DOB is corrected to
    under 18, access is revoked immediately.
-   **Every denial is audited.**

### Students under 18 and adult-student accounts at 18

Parents and guardians are their children's primary digital
representatives until adulthood.

**While the student is under 18:**

-   **No student account and no login credentials are created or
    released.** The student record exists; nothing else.
-   Parents and guardians are the account holders. They access results,
    announcements, attendance, assignments, fees and all other school
    communication about the child through their own accounts.
-   The backend enforces this. Hiding login options in the interface is
    not relied on.

**When the student turns 18, school management activates the
account.** Two ways:

-   **Individual activation.** An administrator finds an eligible
    student (for example Chris), starts the activation, and, when Chris
    is called into the office, opens a controlled full-screen view
    showing only Chris's login ID and a one-time activation code. Chris
    copies them down.
    -   The view hides itself after a few minutes and can be shown only
        once.
    -   A new code can be issued if needed; it cancels the old one.
-   **Bulk activation.** School management lists every eligible student
    (for example all SS3 students aged 18+) and activates them in one
    step.
    -   Each student still gets their own individual code.
    -   **Codes are never listed, exported or printed together.**
    -   Codes are delivered one student at a time in the office, or sent
        to each student's linked parent to hand over, or to the
        student's own email or phone (personal, or a school-domain email
        the school issues).

**Rules** (all enforced by the server):

-   Activation requires an active enrolment, a recorded date of birth
    verified by school staff, and age 18 or over. Age is re-checked when
    activation starts, when the code is shown, when the student
    activates, and on every later request.
-   The student activates with their login ID (school code plus Nurtura
    Student ID or registration number) and the code. They then **set
    their own password** (or Google sign-in) and verify their own email
    or phone.
-   The code works once, expires (24 hours in the office, 7 days when
    sent), and locks after 5 wrong attempts.
-   **Parents must not use the adult student's credentials.** Only the
    student sets the password, sign-in alerts go to the student's own
    contact, and parents keep their own accounts.

**What the adult student sees:** their own permitted dashboard, which
includes:

-   attendance, results, report cards, assignments and announcements
    for their class
-   examination results (never examination content outside a
    supervised review window)
-   **fee status, amount payable, outstanding balance, statements and
    receipts**
-   relevant opportunities (Phase 3), with guardian consent still part
    of the process where appropriate

They get no administrative functions. Messaging the school and other
interactions will be refined from pilot feedback; until then they are
not enabled.

**Parents after activation:** while the student remains enrolled,
parents keep receiving relevant school notifications about them and
keep their guardian responsibilities, including consent for relevant
activities and opportunities.

Every step is audited:

-   eligibility refusal
-   attestation
-   initiation (single or bulk)
-   code shown, issued or cancelled
-   activation
-   failed attempt
-   age denial
-   suspension

The lifecycle uses the same identity system as every other adult, so
details can be refined later without rebuilding it. Built in Phase 1
(milestone M9).

### Legal caution

An age declaration is evidence of what a user stated. It does not
prove age and does not by itself make Nurtura compliant. This age and
parent-representative model **does not automatically guarantee legal
compliance.** The items below are recorded as product and compliance
review items (blueprint doc 13 §3) against the Nigeria Data Protection
Act 2023, related regulations and guidance, and child-safeguarding
requirements:

-   the lawful basis and parental consent for children's data
-   whether a school-recorded, staff-verified DOB is adequate age
    verification
-   whether an 18+ declaration is enough for adult users
-   parents' continued access, notifications and consent role for an
    adult student
-   whether identity-document copies may or must be kept
-   whether guardians must be notified when an adult-student account is
    activated

**Pending legal review does not stop unrelated engineering.** A feature
that genuinely depends on an item (for example adult-student
activation) is built, but released to schools only when its item is
cleared.

------------------------------------------------------------------------

# 5. Non-functional requirements

## 5.1 Security

-   Strong authentication and secure session handling.
-   Role-based access control (RBAC), with scoped permissions.
-   Tenant isolation enforced server-side and preferably supported by
    PostgreSQL row-level security as defence in depth.
-   Least-privilege service credentials.
-   Encryption in transit and at rest.
-   Secure file upload validation and malware scanning strategy.
-   Audit logs for sensitive operations.
-   Rate limiting and abuse prevention.
-   Secure password reset and account recovery (§4.17).
-   MFA for privileged users, with policy-based rollout.
-   No authentication path exists for anyone under 18; every
    authentication checks age (§4.17).
-   Secrets management; no secrets in source control.
-   Dependency and vulnerability management.
-   Backup and restore testing.
-   Incident response process.

## 5.2 Privacy and child safeguarding

-   Design for the Nigeria Data Protection Act 2023 and applicable
    regulations.
-   Obtain appropriate legal advice on lawful basis, parental/guardian
    consent, children's data and controller/processor obligations.
-   Collect only data needed for a defined purpose.
-   Define retention, deletion, correction and export policies.
-   Restrict sensitive student information.
-   Avoid public disclosure of children's records.
-   Children under 18 have no independent access. Parents and guardians
    act for them and receive all communication about them (§4.3,
    §4.17).
-   No third-party access to minors. External organisers never
    communicate with students through Nurtura.
-   Consent and safeguarding for competitions, portfolios, photographs
    and external opportunities.
-   Maintain records of consent and withdrawal where applicable.
-   Provide transparent privacy notices.

## 5.3 Reliability and fault isolation

-   Core attendance, student records and academic workflows should not
    depend on WhatsApp, SMS or AI availability.
-   Notification providers must run asynchronously and fail
    independently.
-   AI outages must not affect core school operations.
-   Payment evidence upload failure must not corrupt a fee ledger.
-   Use retries with backoff, dead-letter handling and idempotency for
    asynchronous work.
-   Avoid distributed transactions across external providers.
-   Provide clear status and retry paths.
-   Define backup, recovery point objective (RPO) and recovery time
    objective (RTO) after operational requirements are validated.

## 5.4 Performance

Set measurable service-level objectives after pilot baselines. Initial
engineering targets to validate: - Common dashboard/API reads: p95 under
500 ms for normal load, excluding external provider latency. - Common
writes: p95 under 800 ms under normal load. - Paginate large lists;
never load an entire school's records by default. - Support bulk
operations with background jobs and visible progress. - Use indexes
based on real query patterns. - Avoid N+1 queries. - Use caching
selectively and invalidate correctly.

These are proposed engineering targets, not guarantees.

**Capacity planning assumptions.** The blueprint sizes Nurtura for
about:

-   5,000+ schools
-   1 million students
-   1.5 million guardians
-   100,000 staff
-   the attendance and notification volumes that follow from these

**These are planning assumptions and proposed capacity targets, not
validated market requirements or existing customer numbers.** They will
be validated through load testing, performance testing, database
profiling and capacity planning (blueprint doc 10 §6). They do not
justify distributed infrastructure on their own: Nurtura keeps the
simplest architecture that reliably supports the validated load, and
scales only when measurements require it, while avoiding choices that
would make reasonable growth unnecessarily expensive.

Four categories are always kept apart (blueprint doc 13 §4):

-   **current expected requirements:** the pilot, 2–3 schools
-   **proposed future capacity targets:** the figures above
-   **verified performance benchmarks:** none yet; produced by spikes
    and load tests
-   **actual production usage:** none yet; reported from the pilot
    onwards

## 5.5 Connectivity and offline-friendly workflows

-   Responsive web application.
-   Mobile-first teacher workflows.
-   Graceful low-bandwidth behaviour.
-   Draft preservation for forms.
-   Retryable network requests.
-   Idempotent writes.
-   Consider offline attendance capture with explicit pending-sync
    status and conflict handling.
-   Do not silently claim an offline action has been saved to the
    central system.
-   Local-network CBT is a distinct capability requiring separate
    architecture and testing.

## 5.6 Accessibility and usability

-   Clear language and familiar school terminology.
-   Large touch targets for mobile users.
-   Minimal steps for common teacher workflows.
-   Useful empty states and error messages.
-   Keyboard accessibility on web.
-   Appropriate contrast and responsive layouts.
-   Age-appropriate exam interface for supervised in-school CBT and
    ExamPrep sittings, the only screens a student uses directly.
-   Avoid interfaces that assume high digital literacy.

------------------------------------------------------------------------

# 6. Information architecture and application surfaces

## 6.1 Public marketing website --- Next.js

Purpose: explain the product, build trust, show real value, generate
demo requests and provide support/contact information.

Suggested routes: - `/` --- Homepage and value proposition. -
`/solutions` --- School operations, teaching, parent engagement, student
development. - `/features` --- Feature catalogue. - `/for-schools` ---
School-owner/principal value. - `/for-teachers` --- Teacher workflow
value. - `/for-parents` --- Parent experience. - `/opportunity-network`
--- Student opportunity vision. - `/examprep` --- Examination
preparation. - `/about` --- Mission, team and principles. -
`/case-studies` --- Verified pilot outcomes only; never fabricate
customer results. - `/request-demo` --- Demo form. - `/contact` ---
Contact. - `/help` --- Public help resources. - `/privacy`, `/terms` ---
Legal pages.

## 6.2 Main web application --- React + TypeScript + Vite

Authenticated application with role-aware navigation.

Possible navigation: - Overview - Students - Admissions - Classes &
Subjects - Attendance - Assignments - Academics & Results - Examinations
/ ExamPrep - Fees & Payments - Staff - Timetable - Communication -
Student Development - Opportunities - Reports & Insights - Support -
School Settings - Subscription & Billing (subscription owner only)

A campus switcher (including "All campuses" for school-wide roles)
appears for users whose role covers more than one campus, and is
hidden for single-campus schools. A school switcher appears for users
with memberships in more than one school.

Navigation must be permission-aware. Do not merely hide controls on the
frontend; enforce permissions in the backend.

## 6.3 Mobile applications --- React Native + Expo

Prioritise: - Parent experience. - Teacher experience. - Push
notifications. - Attendance and assignment workflows. - Parent
acknowledgement and communication. - Results, fee statements and
announcements. - Switching between linked children in one parent
account. - Viewing a child's ExamPrep and mock results (scores and
analytics, never examination content). There is no student app and no
sign-in for anyone under 18. Adult students (after activation) use the
same app with a read-only view of their own records.

The mobile app should not simply shrink the desktop UI. Design workflows
around phone use, limited connectivity and short interactions.

## 6.4 Platform operations console

Separate internal application for: - Tenant onboarding and status. -
Support ticket handling. - Opportunity moderation. - Verified organiser
management. - Notification provider health. - Platform audit and
incident views. - Subscription administration: plans and prices,
billable-count snapshots, invoices, payment confirmation, grace and
restriction status (§4.16). - Audited account-merge and identity
support procedures (§4.17).

Access must be tightly restricted and audited.

------------------------------------------------------------------------

# 7. Technical architecture

## 7.1 Recommended high-level approach

Start with a **modular monolith**: one deployable backend application
with well-defined domain modules, contracts and boundaries. This keeps
deployment and operations manageable while preserving the option to
extract services later when scale or team boundaries justify it.

Do not begin with microservices, Kubernetes, event streaming
infrastructure or multiple databases without demonstrated need.

## 7.2 Recommended stack

### Frontend

-   Main authenticated web app: React + TypeScript + Vite.
-   Marketing website: Next.js + TypeScript.
-   Mobile: React Native + Expo + TypeScript.
-   UI: shared design tokens and component standards; platform-specific
    components where necessary.
-   Forms: React Hook Form with Zod, or an equivalent consistent
    approach.
-   Server state: TanStack Query or a consistent query/cache solution.
-   Local UI state: Zustand or React state where appropriate.
-   Tables/charts: select libraries based on real UX needs.

Avoid maintaining two competing server-state systems without a clear
reason.

### Backend

Recommended default: - Node.js + TypeScript. - NestJS or a similarly
structured framework for modularity, dependency boundaries and
validation. - REST API initially, documented with OpenAPI. - Webhooks
for inbound provider events. - Background job processing for
notifications, imports, report generation and other asynchronous tasks.

Do not choose technology for fashion. The concrete technology choices,
each with reasons, alternatives and trade-offs, are recorded in the
technical blueprint (`docs/blueprint/`, decisions TD-01 to TD-18). Once
approved, the blueprint is the technical source of truth; this PRD
remains the product source of truth.

### Data

-   PostgreSQL as the primary transactional database.
-   Object storage for documents, report cards and attachments.
-   Redis only when needed for queues, rate limiting, caching or
    ephemeral coordination.
-   Search can begin with PostgreSQL capabilities; introduce a dedicated
    search service only when required.
-   Analytics initially through carefully designed reporting
    queries/read models; consider a warehouse later.

### Infrastructure

-   Managed cloud hosting where possible.
-   Separate development, staging and production environments.
-   CI/CD with automated tests and migrations.
-   Centralised structured logs, metrics and error tracking.
-   Automated backups and restore drills.
-   Infrastructure as code when environment complexity justifies it.

## 7.3 Logical architecture

``` text
Next.js Marketing Site        Platform Operations Console
          |                              |
React Web App -------- React Native Mobile Apps
          |                    |         |
          +------ HTTPS API ---+---------+
                     |
     Authentication (adults only: Google /
       email+password / phone+password)
                     |
       Tenant & Campus Resolution
                     |
     Authorization / RBAC (scoped roles)
                     |
          Nurtura Modular Monolith
                     |
   +-----------------+------------------+
   |                 |                  |
 Student &       Academic &         Finance &
 School Core     Assessment         Payments Ledger
   |                 |                  |
 Attendance      Assignments        Reconciliation
   |                 |                  |
 Communication   Development        Reporting
   |                 |                  |
 Opportunities   ExamPrep           Support
                     |
          Platform Billing & Subscriptions
                     |
              Domain Events / Jobs
                     |
       +-------------+-----------------+
       |             |                 |
   Notifications  File Storage      Analytics
       |
 SMS / Email / WhatsApp / Push
       |
 External AI Provider (isolated adapter)
```

The diagram is logical, not a requirement to deploy every box as a
separate service.

## 7.4 Modular monolith boundaries

Suggested backend modules: 1. Identity & Access 2. Tenancy & School
Configuration 3. Academic Structure 4. Students & Guardians 5. Staff &
HR-lite 6. Attendance 7. Admissions 8. Assignments 9. Academic Records &
Grading 10. Examinations & ExamPrep 11. Fees & Ledger 12. Communication
13. Notifications 14. Student Development 15. Opportunities 16.
Reporting & Insights 17. Support 18. Audit 19. Files & Documents 20.
Platform Billing & Subscriptions

Identity & Access owns users, sign-in methods, sessions and scoped role
assignments. Tenancy & School Configuration owns tenants and campuses.
Fees & Ledger (school fees) and Platform Billing (Nurtura's revenue)
never share data or tables.

The technical blueprint (doc 02) maps these modules to code and
database schemas:

-   A shared Kernel provides tenancy transactions, the outbox, jobs and
    the capability gate.
-   "Assignments" becomes Teaching & Learning (assignments and lesson
    plans).
-   Boarding sits within Attendance.
-   Consent records sit within Students & Guardians.
-   The AI assistant sits within Reporting & Insights.

Each module owns its business rules and data access. Other modules
should not reach into its internal implementation. Use application
services, explicit interfaces and domain events where appropriate.

Avoid creating abstractions for hypothetical future requirements. Keep
boundaries clear but practical.

## 7.5 Multi-tenancy, multi-campus and data isolation

Initial recommendation: shared PostgreSQL database with tenant-scoped
rows, strong server-side tenant context and PostgreSQL row-level
security as defence in depth. This is a recommendation to validate with
a security review and load testing.

### Three different identifiers

| Identifier | Meaning | Rule |
|---|---|---|
| `id` | The record's own primary key | Every table has its own `id` (UUID; UUIDv7 recommended for index locality). Never reuse another identifier as a primary key. |
| `tenant_id` | The school organisation using Nurtura | Foreign key on **every** tenant-owned row, including campus-scoped rows, so isolation and RLS never depend on a join. |
| `campus_id` | A campus belonging to that school | Foreign key on **campus-scoped** rows only. Never a primary key, and never a substitute for `tenant_id`. |

Integrity rules:

-   Campus belongs to tenant: `campus (tenant_id, id)` is unique, and
    campus-scoped tables reference it with a composite foreign key
    `(tenant_id, campus_id)`. The database therefore rejects a row that
    points to another school's campus.
-   Cross-table references within a tenant also use composite keys
    `(tenant_id, x_id)` where practical, so a record cannot reference
    another tenant's record.
-   Each table is classified as either school-wide or campus-scoped.
    Avoid a nullable "maybe campus" column. Where something can apply
    to the whole school *or* a campus (announcements, fee categories,
    grading schemes), model that scope explicitly (an audience or
    applicability table, or a declared override).

Initial classification (refine during ERD design):

| School-wide (tenant) | Campus-scoped |
|---|---|
| Tenant, Campus, Membership, Student (identity), Guardian and student-guardian links, StaffProfile, AcademicSession, AcademicTerm, Subject catalogue, default GradingScheme, FeeCategory, Subscription, AuditEvent (with optional `campus_id`) | SchoolSection, AcademicLevel, ClassGroup and arms, StudentEnrollment, TeacherAssignment, AttendanceRegister and entries, Timetable, BoardingHouse, Invoice, journal entries (carry `campus_id` for reporting), BankAccountInstruction, ExamSitting |

-   A **student** belongs to the tenant. Their current campus comes from
    their enrolment, so a campus transfer keeps one record and one
    history.
-   **Academic sessions and terms** are school-wide by default
    (assumption: Nigerian schools usually share one calendar across
    campuses). Campus-specific term dates can be added as an override
    without changing the model.

### School-wide and campus-specific operations

-   Role assignments carry a **scope**: whole school, one or more
    campuses, or narrower (class, subject, boarding house).
-   A proprietor with school-wide scope can view "All campuses" and
    each campus. A campus principal sees only their campus. A teacher
    sees only assigned classes.
-   **The tenant is a hard isolation boundary**, enforced in the
    application and by RLS. **The campus is a permission boundary
    within a trusted tenant**, enforced by authorisation in application
    services. Campus-level RLS can be added later if a school needs it.

Requirements: - Every tenant-owned record has a `tenant_id`;
campus-scoped records also have `campus_id`. - Tenant
context comes from authenticated membership, not arbitrary request
input. - All tenant-scoped queries enforce tenant context. - Database
constraints include tenant scope where appropriate. - Background jobs
carry a verified tenant context. - File storage paths and signed access
are tenant-scoped. - Caches include tenant identity in keys. - Search
and reporting enforce tenant scope. - Automated cross-tenant isolation
tests. - Platform support access is separate, explicit and audited.

Campus-scoped reads and writes are checked against the user's role scope
on every request. Reports that combine campuses show only the campuses
in the user's scope.

## 7.6 Identity, roles and permissions

Use RBAC with scoped relationships and, where needed, attribute-based
checks.

Example roles: - Proprietor - Principal - Vice Principal -
Administrator - Bursar - Teacher - Class Teacher - Subject Teacher -
Boarding Staff - Invigilator - Parent/Guardian - Organiser
Representative - Platform Support Agent - Opportunity Moderator -
Platform Billing Administrator - Platform Administrator

There is no role for students under 18: they cannot sign in (§4.3,
§4.17). An adult student, after activation, gets self-scoped, read-only
access to their own records.

Each role assignment has a scope (school, campus(es), class, subject or
boarding house), as described in §7.5.

Examples: - Parent can access only linked children. - Teacher can access
assigned classes/subjects and permitted student data. - Bursar can
manage fee records but not private academic observations by default. -
Principal can access school-level academic and operational information
according to policy. - Platform support can access ticket context and
only approved diagnostic data.

Do not rely on role names alone. Use explicit permission checks such as
`attendance.mark`, `results.approve`, `fees.confirm_payment`,
`student.view_sensitive`, `announcement.publish`, `guardian.link`,
`exam.invigilate`, `subscription.manage`.

## 7.7 Data model --- initial conceptual entities

Every entity has its own `id` primary key. Tenant-owned entities carry
`tenant_id`, and campus-scoped entities also carry `campus_id` (§7.5).

Identity (adults only): - User - AuthIdentity (one per sign-in method:
Google, email, phone) - Session - Invitation - PolicyAcceptance (Terms
of Service / Privacy Policy version accepted) - AgeDeclaration -
Membership (user ↔ tenant) - RoleAssignment (role + scope)

Core: - Tenant - Campus - Role - Permission - StaffProfile -
StaffCampusAssignment - ParentGuardian (linked to a User once the
guardian registers) - Student (has a Nurtura Student ID and a
school-attested date of birth) - StudentAccount (created only at
activation, 18+) - StudentAccountActivation (one per code; bulk
batches) -
StudentGuardian -
AcademicSession - AcademicTerm - SchoolSection - AcademicLevel -
ClassGroup - ClassArm - Classroom - StudentEnrollment - Subject -
TeacherAssignment

Attendance: - AttendanceRegister - AttendanceSession - AttendanceEntry -
AttendanceCorrection - BoardingHouse - BoardingHouseAssignment -
LeaveRequest - StudentMovementRecord

Learning: - Assignment - AssignmentRecipient - AssignmentAttachment -
AssignmentAcknowledgement - AssignmentSubmission - LessonPlan -
Assessment - AssessmentComponent - Score - GradingScheme - GradeBand -
ReportCard - ReportCardComment - Examination - ExaminationSession -
ExamSitting (staff-supervised, in school) - Question - QuestionOption -
CandidateAttempt - CandidateAnswer - MarkingScheme

Finance (school fees, §7.9): - FeeCategory - FeeStructure -
StudentAccount - StudentInvoice - InvoiceLine - InstalmentSchedule -
DiscountAward - PaymentEvidence - PaymentTransaction - PaymentAllocation -
Receipt - LedgerAccount - JournalEntry - JournalLine -
AccountBalance (derived, rebuildable) - BankAccountInstruction

Platform billing (§4.16): - SubscriptionPlan - PlanPrice -
TenantSubscription - SubscriptionPeriod - BillableCountSnapshot -
BillableCountItem - SubscriptionInvoice - SubscriptionPayment -
SubscriptionStatusChange - MessageUsage

Communication: - Announcement - AnnouncementAudience - Notification -
NotificationDelivery - Conversation - ConversationParticipant -
Message - Meeting - MeetingAttendance - MeetingActionItem

Development: - DevelopmentCategory - StudentObservation -
StudentAchievement - RecognitionCategory - RecognitionEligibilityRule -
StudentRecognition - StudentPortfolioItem - ConsentRecord

Opportunities: - Opportunity - OpportunityOrganiser -
OrganiserVerification - OpportunityEligibility - OpportunityLocation -
SchoolNomination - StudentNomination - ParentalConsent -
OpportunityOutcome

Platform: - SupportTicket - SupportMessage - SupportAssignment -
AuditEvent - FileObject - BackgroundJob - IntegrationConfiguration

The physical schema, including which of these entities are merged into
one table, is in the technical blueprint (doc 03).

This is a conceptual inventory, not a mandate to create every table
immediately. Refine through entity relationship modelling and workflow
design.

## 7.8 Audit design

For sensitive operations, record: - Actor and role. - Tenant and
campus. - Action. - Entity type and identifier. - Timestamp. -
Request/correlation ID. - Reason where required. - Before/after values
or a safe structured change record. - Source/channel where relevant.

Audit records should be append-only for normal application users.
Restrict access and avoid logging passwords, tokens, full sensitive
documents or unnecessary personal information.

## 7.9 School fee ledger design

**Decision:** an append-only, double-entry journal per tenant, with
explicit payment allocations, and balances derived from the journal.

### Why

The requirements (part payments, instalments, discounts, scholarships,
adjustments, reversals, receipts, historical reporting, full audit) all
need one property: **you can always reconstruct how a balance was
reached.** A mutable `balance` column cannot provide that. An
append-only journal can, and double entry adds an invariant that
catches posting errors automatically: in every entry, debits equal
credits.

### Model

-   **Money** is stored as integer kobo (`bigint`) with a currency
    code. Never floating point.
-   **Business documents** record intent: invoice and invoice lines,
    discount/scholarship award, payment transaction, adjustment,
    reversal. Each has a state history.
-   **Journal entries** record financial effect. A JournalEntry has
    two or more JournalLines whose amounts sum to zero, and references
    the business document, actor, reason, effective date and campus.
-   **A small, system-defined chart of accounts per tenant.** Users
    never see debit/credit terms; they see statements.
    -   Student Receivable (one sub-account per student account).
    -   Fee Income (one per fee category).
    -   Discounts & Scholarships (contra-income).
    -   Waivers & Write-offs.
    -   Bank/Cash clearing (one per configured bank account or method).
    -   Unallocated Credit (overpayments and advance payments).

| Event | Posting |
|---|---|
| Invoice issued | Dr Student Receivable / Cr Fee Income (one line per fee category) |
| Discount or scholarship applied | Dr Discounts & Scholarships / Cr Student Receivable |
| Parent submits evidence | **No posting.** Evidence is a document awaiting review. |
| Bursar confirms payment | Dr Bank/Cash / Cr Student Receivable (any excess goes to Unallocated Credit) |
| Reversal | A new entry mirroring the original, referencing it, with a mandatory reason. The original is never changed. |
| Adjustment or write-off | A new entry with reason and approver |

-   **Allocations** link a confirmed payment to specific invoice lines,
    so the system can say which fees are paid. Part payments and
    instalments are simply several allocations. The default allocation
    order is configurable (for example tuition first, or oldest first).
    Reallocating means reversing the allocation and creating a new one;
    allocations are append-only too.
-   **Instalment schedules** attach due dates and amounts to an invoice.
    They post nothing; "overdue" is calculated by comparing the
    schedule with allocations.
-   **Balances** are the sum of journal lines. For speed, an
    `AccountBalance` table is updated in the same database transaction
    as each posting. It can be rebuilt from the journal at any time,
    and a nightly reconciliation job compares the two and alerts on any
    difference.
-   **Immutability is enforced by the database:** the application's
    database role cannot UPDATE or DELETE journal, allocation or
    receipt rows (privileges revoked and/or triggers). All postings go
    through one posting service in the Fees & Ledger module, so no
    other module writes financial rows.
-   **Receipts** get a gapless, per-tenant (optionally per-campus)
    number assigned in the same transaction as confirmation. Reprints
    are marked as reprints. A reversed payment's receipt is shown as
    void, never deleted.
-   **Idempotency keys** on confirmation and posting, so a retried
    request or job can never post twice.
-   **Term close (optional):** a school can lock a past term.
    Corrections after close are posted in the current period and
    reference the original entry.

### Trade-offs

-   **Costs:** more rows and more concepts than a balance column;
    reporting needs prepared views or read models; developers must
    always post through the posting service; the team must understand
    basic double-entry rules.
-   **Benefits:** every balance is explainable line by line; reversals
    and corrections are clean and visible; an invariant (each entry
    sums to zero, receivables match the sum of student balances) can
    be tested automatically; reports by campus, term and fee category
    come from the same source; and the books are easy to export to the
    school's own accounting tools.
-   **Alternatives rejected:**
    -   A mutable balance with an audit log: history lives in a
        secondary log that can drift from the truth.
    -   A single-entry signed transaction list: simpler, but no
        built-in invariant, and income, discount and write-off
        reporting has to be rebuilt by hand.
-   **Boundary:** Nurtura records fees owed to the school and payments
    the school has confirmed. It is not the school's full accounting
    system or general ledger, and it never moves money.

Platform subscription billing (§4.16) follows the same principles (money
in kobo, append-only records, corrections by new records such as credit
notes) with its own tables. It does not need a double-entry journal,
because Nurtura's own revenue accounting lives in Nurtura's accounting
system. The two are never mixed.

------------------------------------------------------------------------

# 8. Integration and resilience architecture

## 8.1 Notification provider abstraction

Create an internal notification interface rather than binding business
logic directly to one vendor.

Channels: - In-app. - Push. - Email. - SMS. - WhatsApp Business
provider, subject to approved templates and provider policies.

Requirements: - User/guardian contact preferences and consent. -
School-configured channel priorities. - Message templates. - Delivery
status where provider supports it. - Retry with backoff. - Dead-letter
queue and manual retry. - Provider failure isolation. - Cost and
delivery reporting, recorded per tenant and campus (it feeds
subscription usage, §4.16). - Idempotency to prevent duplicate
broadcasts. - Sign-in and recovery one-time codes travel on a separate
high-priority path that is never queued behind bulk broadcasts.

A WhatsApp outage must not prevent a teacher from creating an assignment
or saving it in the system.

## 8.2 File storage

-   Store file metadata in PostgreSQL and bytes in object storage.
-   Use private buckets by default.
-   Issue short-lived signed URLs after authorisation.
-   Validate file type and size.
-   Scan uploaded files.
-   Enforce tenant and record permissions.
-   Use lifecycle/retention policies.
-   Avoid public permanent URLs for student documents.

## 8.3 Background jobs

Use background jobs for: - Bulk imports. - Bulk notifications. -
Report-card generation. - Large exports. - Scheduled reminders. - Data
reconciliation. - Analytics materialisation. - Provider retries.

Jobs must be idempotent, observable and retry-safe.

## 8.4 Failure isolation

Examples: - AI unavailable: normal app still works. - SMS provider
unavailable: in-app notifications still work; failed SMS can retry. -
WhatsApp provider unavailable: assignments remain saved and other
channels continue. - Report generation fails: scores remain saved;
generation can be retried. - File upload fails: transaction is not
falsely marked complete. - Analytics job fails: transactional workflows
continue. - External provider latency must not block core request paths
unnecessarily.

------------------------------------------------------------------------

# 9. UX principles and representative scenarios

The product must demonstrate rich, realistic workflows using synthetic
demo data. Never use real children's data in public demos.

## 9.1 Demo scenario: Nursery assignment

A teacher in "Nursery 1A -- Sunshine" creates a Phonics assignment: -
Complete pages 12 and 13. - Practise letters A--E. - Due Friday. -
Notify parents through configured channels.

Demo should show: - Assignment creation. - Parent notification
preview. - Successful, pending and failed channel deliveries. - Parent
acknowledgement. - Outstanding submission list. - Teacher's verbal
communication remains possible.

## 9.2 Demo scenario: Attendance discrepancy

A teacher records a student present at 7:42 AM. Later, a school manager
investigates an attendance discrepancy.

Demo should show: - Original attendance entry. - Actor and timestamp. -
Correction history if changed. - Reason for change. - Clear wording that
attendance records a point-in-time check and does not guarantee
continuous presence.

Do not simulate the app knowing a student's physical location when no
such capability exists.

## 9.3 Demo scenario: Student with multiple strengths

A student has lower English scores but strong Mathematics performance
and exceptional athletics participation.

Demo should show: - Subject-level academic profile. - Constructive
support recommendation for English. - Mathematics strength. - Teacher
observation about athletics. - Eligibility for an athletics
opportunity. - Parent consent workflow. - Recognition without labelling
the child as a failure.

## 9.4 Demo scenario: Mock examination progression

A JAMB candidate takes three mock examinations in supervised school CBT
sittings, started by an invigilator (no student login). After each
sitting, the candidate reviews their performance during the review
window on the school device. When it expires, the session closes and
cannot be reopened. Afterwards only scores and analytics remain
visible, to the parent and the school.

Show: - Four-subject configuration based on a valid sample
combination. - Scores by subject. - Overall score. - Topic-level
weaknesses where supported. - Improvement or decline across attempts. -
Class cohort dashboard. - Recommended revision focus.

Use realistic synthetic scores and dates. Ensure charts and summaries
are mathematically consistent.

## 9.5 Demo scenario: Fees

A parent receives a fee statement, pays directly into the school's bank
account, uploads evidence and waits for bursar confirmation.

Show: - Amount due. - School bank instructions. - Evidence submitted. -
Status "Awaiting bursar confirmation". - Bursar verification. -
Confirmed payment and receipt. - Ledger update.

Never show a payment as confirmed merely because an image was uploaded.

## 9.6 Demo scenario: School opportunity

A verified organiser publishes a cooking competition for eligible
students in Lagos.

Show: - Opportunity detail. - Eligibility. - School notification. -
Principal review. - Student nomination. - Parent consent. - Submission
and outcome. - Achievement recorded in the student's development
profile. - That the organiser never contacts the student; all contact
goes through the school and the parent.

## 9.7 Demo scenario: School announcements and PTA

Show a resumption announcement, PTA meeting invitation, agenda, meeting
summary awaiting approval and final approved summary distributed to
parents.

## 9.8 Demo scenario: Support

A school reports that a teacher cannot submit examination results.

Show: - Ticket creation. - Priority and reference. - Assignment to
support agent. - School-visible progress. - Internal investigation notes
with restricted access. - Resolution and school confirmation.

## 9.9 Demo scenario: Multi-campus school

BrightPath Schools runs two campuses (for example Lekki and Ikeja).

Show: - The proprietor viewing school-wide attendance and fee totals,
then drilling into each campus. - A campus principal who sees only
their campus. - A student transferring between campuses, keeping one
record and one history. - A school-wide announcement next to a
campus-only announcement.

## 9.10 Demo scenario: One parent, three children

A parent has three children: one in Nursery, one in Primary at the
same campus, and one in JSS at the other campus.

Show: - One sign-in reaching all three children. - Switching between
children. - A combined view of fees and outstanding assignments. -
That the parent cannot add a child by typing a Student ID; links come
only from the school.

## 9.11 Demo scenario: Subscription overview (Simulated)

Show the proprietor's subscription page: billable student and staff
counts per campus with the snapshot date, the term invoice at
illustrative prices (clearly marked as illustrative), status and renewal
date, and how a grace-period notice looks.

------------------------------------------------------------------------

# 10. Design system and demo data strategy

## 10.1 Design direction

The product should feel trustworthy, modern, calm and exceptionally easy
to use. Avoid an overly playful interface that undermines confidence,
but make child-facing experiences welcoming and age-appropriate.

Design for: - Dense administrative work on desktop. - Quick teacher
workflows on mobile. - Clear parent summaries. - Accessible typography
and contrast. - Consistent terminology. - Useful empty, loading, error
and offline states. - Clear distinction between draft, pending,
confirmed, failed and completed states.

## 10.2 Rich synthetic demo environment

Create a seeded demo tenant such as "BrightPath Schools" with multiple
sections and two campuses.

Include synthetic: - Nursery, primary and secondary levels. - Multiple
class arms and custom class names. - Students and multiple-child parent
accounts. - Teachers and role assignments. - Subjects and class
allocations. - Attendance patterns. - Assignments with mixed
delivery/acknowledgement/submission states. - Fee structures and mixed
payment statuses. - Examination scores and report cards. - Mock exam
attempts over time. - Student observations and achievements. -
Opportunity listings and nominations. - Announcements, PTA events and
support tickets.

Data must be internally consistent. Do not create contradictory counts
or charts. Clearly label demo content and never present fictional school
results as real customer outcomes.

Demo interactions should be functional where feasible: changing filters,
switching students, marking attendance, creating an assignment, changing
payment state through a simulated bursar workflow, comparing mock
attempts and progressing a support ticket.

## 10.3 Demonstration environment: Functional, Simulated and Planned

**The problem this solves.** Prospective schools should experience the
complete Nurtura vision, not a handful of screens. But Nurtura is built
in phases, so when a school sees the demo, some capabilities are fully
built, some depend on outside parties that cannot be real in a demo,
and some are not built yet. A demo that hides that difference would
mislead schools. A demo that shows only finished features would
undersell the product. The answer is to show everything and label
everything.

Every capability in the demo carries one of three labels:

| Label | Meaning | Example |
|---|---|---|
| **Functional** | Real Nurtura code on the real backend, using demo data. Actions work and persist in the demo tenant. | Marking attendance, creating an assignment, bursar confirmation |
| **Simulated** | The Nurtura workflow is real, but an outside party is simulated. No real message is sent and no real organisation is involved. | SMS/WhatsApp delivery outcomes, a parent's bank transfer, an organiser's reply |
| **Planned** | Designed but not built yet. Shown as a guided preview with its target phase. Read-only, with no buttons that pretend to work. | An AI assistant preview shown before Phase 3 |

Rules:

-   Labels are visible on the screen (a badge plus a one-line
    explanation), not only in a sales script.
-   Labels come from **one capability registry**, not hard-coded per
    screen. When a feature ships, changing its status in the registry
    updates the demo everywhere.
-   Sales and marketing material must never describe a Planned
    capability as available.
-   The demo tenant is flagged `is_demo`, isolated like any other
    tenant, never sends real external messages, contains only
    synthetic people, and can be reset to a known state.
-   Planned previews use the same design system and synthetic data, so
    the demo still feels like one product.

**What this means for Phase 1.** Phase 1 delivers the operational
foundation as Functional. The demo already presents P1, P2 and Later
capabilities as Simulated or Planned, and each moves to Functional as
its phase ships. The demo grows with the product, and nothing is
overstated.

------------------------------------------------------------------------

# 11. Roadmap and delivery strategy

The phases below are the **order of implementation** for the full
Nurtura scope. Every capability in this document appears in a phase;
none is dropped. Each phase ends with complete, tested workflows, not
partial screens.

Phase 1 is delivered as **ten sequential engineering milestones**
(M1–M10), each with an objective, dependencies, deliverables, acceptance
criteria, required automated tests, a demonstrable end-to-end workflow
and explicit completion conditions. Phase 1 modules are not built
simultaneously. Phase 0 includes technical validation spikes before
full implementation. Details: blueprint docs 12 and 15.

## Phase 0 --- Discovery and validation

-   Interview proprietors, principals, teachers, bursars and parents.
-   Observe real school workflows.
-   Validate class naming and academic structures.
-   Review competitor products and customer complaints.
-   Validate connectivity and device realities.
-   Confirm legal and privacy obligations, including the age and
    parent-representative model (§4.17).
-   Select pilot schools with different operating models.
-   Define measurable pilot outcomes.
-   Run technical validation spikes (authentication and account
    lifecycle, age verification, tenant isolation, schema and ORM,
    background jobs, file storage, notification providers, examination
    timing, deployment and operating costs).

## Phase 1 --- Operational foundation (P0)

-   Tenant and school configuration, with multi-campus support.
-   Adult identity: Google, email + password and phone + password, one
    identity per person, invitations, sessions, recovery, MFA for
    privileged roles, and the age check on every authentication.
-   Adult-student account activation at 18 (individual and bulk) and
    the adult-student dashboard; no accounts or credentials under 18.
-   Scoped roles and permissions.
-   Academic sessions, sections, levels, classes and arms.
-   Student records with Nurtura Student IDs; guardian records and
    school-controlled linking.
-   Staff records (P0 core of §4.4).
-   Attendance and audit.
-   Assignments and parent notifications, with messaging cost controls
    (messaging included in the subscription).
-   Announcements.
-   Parent-teacher conversations (P0 core of §4.8).
-   Fees on the append-only ledger, with manual payment confirmation.
-   Assessment and report cards.
-   Basic parent and teacher experiences.
-   Support centre foundation.
-   Subscription foundation with manual invoicing (§4.16).
-   Demonstration environment with Functional / Simulated / Planned
    labels (§10.3).

## Phase 2 --- Workflow automation (P1)

-   Admissions.
-   Timetable.
-   Lesson plans.
-   Parent-teacher communication (P1 extended of §4.8).
-   Staff management (P1 extended of §4.4).
-   Student development profiles.
-   Recognition.
-   CBT engine with supervised sittings, server-authoritative timing,
    review windows and automatic closure.
-   ExamPrep in supervised school sittings.
-   Boarding-house workflows.
-   Subscription automation: payment provider adapter, reminders,
    renewal.
-   Consented record transfer between Nurtura schools.

## Phase 3 --- Differentiation and intelligence (P2)

-   Student Opportunity Network.
-   Verified organiser ecosystem.
-   Advanced analytics.
-   School intelligence assistant.
-   Academic early-warning insights.
-   Advanced multi-campus analytics.

## Phase 4 --- Ecosystem expansion

-   Library and inventory.
-   Transport.
-   Advanced cross-campus operations.
-   Local-network CBT.
-   Dedicated exam client if justified.
-   Advanced institutional improvement.
-   Additional integrations.

Do not treat phases as a reason to postpone discovery of later domains.
Design stable boundaries early, but implement only what has been
validated and prioritised.

------------------------------------------------------------------------

# 12. Pilot strategy and success measures

Pilot with approximately 2--3 schools with different operational
realities, for example: - A nursery and primary school. - A combined
primary and secondary school. - A boarding school or a school with more
complex attendance needs. - Ideally, at least one of them running more
than one campus.

Pilot schools may run on a trial or pilot subscription status. Their
billable counts are still produced, so the billing model is tested
before prices are final.

Possible success measures: - Time required to mark and submit
attendance. - Time required to create and broadcast an assignment. -
Percentage of parents successfully reached through their preferred
channel. - Assignment acknowledgement and submission visibility. - Time
required to prepare report cards. - Fee reconciliation accuracy and
time. - Reduction in repeated manual enquiries. - Teacher adoption and
weekly active use. - Parent engagement. - Support response and
resolution times. - Data import accuracy. - User-reported ease of use.

Do not invent success metrics or publish pilot results before they are
measured and approved.

------------------------------------------------------------------------

# 13. Key product risks and mitigations

  -----------------------------------------------------------------------
  Risk                                Mitigation
  ----------------------------------- -----------------------------------
  Teachers perceive the system as     Co-design workflows; minimise data
  extra work                          entry; mobile-first tasks; bulk
                                      actions

  Parents do not use apps             SMS, email, WhatsApp where
                                      consented; verbal and paper
                                      communication remain valid

  Poor connectivity                   Retry, draft preservation,
                                      low-bandwidth design, carefully
                                      scoped offline workflows

  Incorrect attendance records        Actor/time audit, correction
                                      reasons, staff accountability and
                                      school procedures

  Payment evidence mistaken for       Separate submitted evidence from
  payment                             bursar-confirmed payment

  Different school structures         Configurable sections, levels, arms
                                      and display labels

  Inaccurate AI outputs               Authorised retrieval, deterministic
                                      tools, human review and refusal
                                      boundaries

  Exposure of children's information  Least privilege, tenant isolation,
                                      consent, audit and privacy review

  Unsafe opportunity organisers       Verification, moderation, parental
                                      consent and no direct unsolicited
                                      contact with minors

  Overly broad MVP                    Pilot, prioritisation and explicit
                                      deferral of non-essential modules

  Vendor dependency                   Provider adapters and replaceable
                                      integrations

  Feature overload                    Validate actual usage and outcomes
                                      before expanding

  Full scope spreads the team thin    Phase implementation; finish
                                      end-to-end workflows per phase;
                                      design foundations once

  Demo overstates what is built       Functional / Simulated / Planned
                                      labels from one capability
                                      registry (§10.3)

  Account takeover (SIM swap,         Verified-only linking, MFA for
  email pre-registration)             privileged roles, new-device and
                                      credential-change alerts

  Parent wrongly linked to a child    Linking only by authorised staff
                                      or invitation to the contact on
                                      record; Student ID is not a
                                      credential; links audited

  Disputed per-head subscription      Snapshot counts stored with the
  counts                              records counted and visible to
                                      the school

  Subscription enforcement harms      Warnings before restriction;
  school operations or safety         attendance, roll calls and
                                      emergency notices never
                                      restricted; the school's data
                                      always viewable and exportable

  Ledger errors or silent history     Append-only double-entry journal,
  rewriting                           database-enforced immutability,
                                      nightly reconciliation

  Messaging costs exceed              Cheapest channel first; fair-use
  subscription revenue                allowances; soft limits that never
                                      block critical messages; cost
                                      monitoring; prices from measured
                                      costs

  A minor gains access through        No account before activation; age
  account activation                  re-checked at first sign-in and on
                                      every request; staff DOB
                                      attestation; single-use codes

  Examination content exposed after   Server-timed sittings; device-bound
  the sitting                         attempts; review window; permanent
                                      closure; audit
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 14. Decisions, assumptions and open questions

## 14.1 Decided (product owner, 25 November 2026)

| # | Decision | Section |
|---|---|---|
| D1 | The full vision (P0, P1, P2, Later) is in scope; phases set implementation order only | §0, §4, §11 |
| D2 | The demo shows the full vision, labelled Functional / Simulated / Planned | §10.3 |
| D3 | Multi-campus from day one; `tenant_id`, `campus_id` and `id` are distinct | §7.5 |
| D4 (revised 2.2) | Students under 18 have no access and no credentials; parents and guardians are their digital representatives and account holders; the Student ID is not a credential | §4.3, §4.17 |
| D5 | Schools pay a per-head, per-term subscription; prices illustrative | §4.16 |
| D6 | Fee ledger: append-only double-entry journal (delegated to engineering) | §7.9 |
| D7 | Adult sign-in through Google, email + password and phone + password, as one identity, with an 18+ declaration | §4.17 |
| D8 | Working name: Nurtura | All |
| D9 (revised 2.1) | CBT and ExamPrep run only in supervised school sittings with server-authoritative timing, a separately configured review window and permanent closure; no home practice or home access to completed examinations | §4.13 |
| D10 (revised 2.2) | At 18, school management activates the account, individually (controlled one-time reveal) or in bulk (individual codes, never exposed together), delivered in person, via the parent, or to the student's own contact; the adult sets their own credentials; built in Phase 1 (M9) | §4.17 |
| D11 | Overdue subscriptions: warnings to management, then restricted activities. The school's data remains its property and is always viewable and exportable | §4.16 |
| D12 | Google sign-in links automatically only when both sides are verified | §4.17 |
| D13 (2.1) | Every authentication checks age; anyone under 18 is denied | §4.17 |
| D14 (2.1) | Messaging and notification costs on all supported channels are covered by the school's subscription, protected by fair-use and cost controls | §4.16 |
| D15 (2.1, 2.2) | Capacity figures are planning assumptions; current requirements, future targets, verified benchmarks and actual usage are tracked separately; no over-engineering for unvalidated numbers | §5.4 |
| D16 (2.1, 2.2) | Phase 1 is delivered as ten sequential milestones (M1–M10), each with objective, scope, tasks, dependencies, database, API, frontend, security, testing, acceptance criteria, deliverables and a demonstrable outcome; preceded by critical technical spikes | §11 |
| D17 (2.2) | Guardians receive general school communications only while at least one linked child is actively enrolled; specific, still-relevant messages about a departed child may continue | §4.7 |
| D18 (2.2) | The examination review window opens only after the whole sitting has closed; duration, closure and review expiry are server-enforced | §4.13 |
| D19 (2.2) | Adult students see their fee status, amount payable and outstanding balance; access is limited to relevant student-facing functions; other permissions are refined from pilot feedback | §4.17 |
| D20 (2.2) | Legal review is a tracked compliance item; it gates only the features that genuinely depend on it, never unrelated engineering | §4.17 |
| D21 (2.2) | Unresolved details get a documented, conservative, reversible assumption and do not delay unrelated work | §14.3 |

## 14.2 Engineering assumptions (reversible; revisit with evidence)

| Assumption | Implication if wrong |
|---|---|
| Academic sessions and terms are school-wide; campuses may override dates later | Campus-specific calendars need an override table, not a redesign |
| Billable counts use a configurable snapshot date per term, per campus | Different counting rules are plan configuration, not code |
| Subscription terms follow each school's own term dates | Schools without clear terms need a fallback period |
| Cross-school record transfer is not automatic | Transfers between Nurtura schools wait for the Phase 2 consented process |
| Nurtura is not the school's general ledger | Schools wanting full accounting need an export or integration |

## 14.3 Still open (need evidence; not blockers for architecture)

1.  Exact first-school segment and pilot selection.
2.  Local grading schemes and report-card variations across pilot
    schools.
3.  Parent communication channel preferences and provider costs.
4.  Offline attendance requirements and acceptable sync behaviour.
5.  Scope of staff HR and payroll. Payroll is not assumed until
    explicitly decided.
6.  Exact JAMB/WAEC/NECO content licensing and subject-combination
    maintenance.
7.  Legal basis, consent and retention for student observations, photos
    and portfolios.
8.  Support operating hours and service-level commitments.
9.  Hosting region, data residency and disaster-recovery requirements.
10. Final subscription prices, minimum charges, pilot terms, plan tiers
    and fair-use messaging allowances (messaging itself is included:
    D14).
11. VAT and invoicing obligations on subscription invoices
    (professional tax advice).
12. Legal review of registration, age declaration, consent and recovery
    under the Nigeria Data Protection Act 2023.
13. Legal and commercial clearance of the Nurtura name and trademark.
14. Channels for overdue-subscription warnings (email, phone call from
    a Nurtura representative, others) and the exact list of activities
    restricted after the grace period.
15. Data retention period after a school cancels, before deletion or
    return.
16. Legal review of the age and parent-representative model (§4.17,
    Legal caution). Tracked as compliance items; it gates the release of
    adult-student activation only.
17. Further adult-student permissions (messaging the school and other
    interactions). Working assumption: not enabled; refined from pilot
    feedback.

Each open item has a conservative working assumption and names the only
milestone it can block (blueprint doc 13 §2–§3). Minor uncertainties
do not delay unrelated engineering.

------------------------------------------------------------------------

# 15. Acceptance criteria for the first operational release

The first release is not complete merely because screens exist.

It should demonstrate that:

-   A school can be onboarded and configured without developer
    intervention for ordinary setup.
-   A school can create sections, levels, class arms and custom display
    names.
-   A school can add a second campus without data migration. School-wide
    and campus-scoped users see exactly their scope.
-   Students can be imported with validation and duplicate warnings, and
    each receives a Nurtura Student ID.
-   No one under 18 can sign in: no student account or credential
    exists before activation at 18, every authentication checks age,
    and tests prove it.
-   School management can activate adult-student accounts individually
    and in bulk without ever exposing codes together.
-   A guardian whose last child has left receives no general school
    announcements, but still receives flagged, child-specific notices.
-   Parents can be linked to multiple children and reach all of them from
    one account.
-   A parent cannot link themselves to a child using a Student ID.
-   Google, email and phone sign-in for the same verified person resolve
    to one user, and unverified identities are never auto-linked.
-   Teachers can access only assigned classes and permitted records.
-   Attendance can be recorded and its history audited.
-   Teachers can create assignments and broadcast parent notifications.
-   Notification delivery states are represented honestly.
-   Parents can view their own children's relevant information.
-   School announcements can target the correct audience.
-   Fees can be billed and payments confirmed manually by authorised
    bursars.
-   Payment evidence alone cannot mark a payment confirmed.
-   Every journal entry balances. Every student balance can be rebuilt
    from the journal. The application cannot update or delete journal
    rows.
-   A school's billable counts and subscription invoice can be produced
    and explained. Management is warned before any restriction, and a
    restricted school can still view and export all its data.
-   Every demo capability shows its Functional / Simulated / Planned
    label.
-   Schools can configure grading and generate report cards.
-   Sensitive changes are audited.
-   Cross-tenant access tests pass.
-   Optional provider failures do not break core workflows.
-   Demo data is rich, coherent and clearly synthetic.
-   Core workflows are tested on common mobile devices and low-bandwidth
    conditions.

------------------------------------------------------------------------

# 16. Closing product statement

With Nurtura, we are building more than software that records what
happens in a school.

We are building a system that helps schools operate responsibly, gives
teachers more room to teach, gives parents better visibility, gives
school leaders clearer information, recognises the many dimensions of a
child's development and creates pathways to meaningful opportunities.

The product should be useful on an ordinary Monday morning, not only
impressive during a sales demonstration.

Its greatest achievement should not be the number of modules it
contains. It should be the real work it removes, the relationships it
supports, the trust it earns and the opportunities it helps make
possible.

**Help schools recognise, nurture and prepare children for life --- not
merely prepare them to pass examinations.**
