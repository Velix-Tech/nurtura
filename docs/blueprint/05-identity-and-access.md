# 05 — Identity, Authentication, Authorisation and Permission Matrix

Product rules come from PRD §4.3 and §4.17. In short:

-   Only adults (18+) can sign in.
-   Sign-in methods: Google, email + password, phone + password.
-   One person has one identity.
-   Students under 18 have no account and no access. Parents and
    guardians are the account holders and act for them.
-   At 18, school management can activate an account for the adult
    student, individually or in bulk, after age verification (§3.5).
    Parents keep their access and consent responsibilities.

## 1. TD-07: Build the identity module, don't rent it

**Recommend:** an Identity & Access module owned by Nurtura, built on
vetted primitives:

-   `argon2` for password hashing.
-   `openid-client` for Google OIDC.
-   `libphonenumber-js` for phone normalisation.
-   `otplib` for TOTP.
-   `@simplewebauthn` for passkeys (later).

Sessions are opaque and stored server-side.

**Why:**

-   **Phone + password** with shared-password linking across email and
    phone is unusual. Most hosted identity providers support phone only
    as passwordless OTP, or need workarounds.
-   **The linking rules** (auto-link only when both sides are verified;
    never auto-merge) are product rules we must control exactly.
-   **Cost:** with 1.5M+ parents, per-monthly-active-user pricing from
    hosted providers becomes a major cost.
-   **Data residency and tenancy** (memberships, invitations, guardian
    linking) sit naturally inside our database and transactions.

**Alternatives considered:**

| Option | Why not chosen |
|---|---|
| Auth0 / Clerk | Strong security features, but MAU cost at our scale, phone+password limits, and identity data outside our residency control |
| AWS Cognito | Supports phone as username with password and Google federation, but rigid account-linking behaviour, awkward customisation and migration lock-in |
| Keycloak (self-hosted) | Very capable, but heavy to operate and customise (Java SPIs) for a small team |
| Better Auth / Lucia-style libraries | Reasonable building blocks. We may adopt pieces, but core flows and linking rules stay in our own code and tests. |

**Trade-off:** we own security-critical code. Mitigations:

-   Small surface area and well-known primitives.
-   Exhaustive tests, including abuse cases.
-   External penetration test before the pilot.
-   Rate limiting everywhere.
-   No custom cryptography.

## 2. Sign-in methods and linking

```mermaid
flowchart TD
  A[Sign-in attempt] --> B{Method}
  B -->|Email + password| E[Find verified email identity → user → check password]
  B -->|Phone + password| P[Normalise to E.164 → verified phone identity → user → check password]
  B -->|Google| G[OIDC code + PKCE → verify ID token → sub]
  G --> G1{Identity with this Google sub?}
  G1 -->|yes| OK[Sign in]
  G1 -->|no| G2{Google email_verified AND matches a user's VERIFIED email?}
  G2 -->|yes| L[Attach Google identity to that user, notify all channels] --> OK
  G2 -->|no, email unverified on existing account| R[Refuse auto-link: ask user to sign in with existing method, then link in settings]
  G2 -->|no match| N[New registration flow]
  E --> M{MFA required?}
  P --> M
  OK --> M
  M -->|yes| T[TOTP / recovery code] --> S[Create session]
  M -->|no| S
```

**Rules:**

-   One `password_credential` per user. Email + password and phone +
    password check the same password.
-   A verified email, verified phone or Google subject belongs to at
    most one user (unique partial index).
-   **Unverified identities can't be used to sign in.** Registration
    verifies at least one contact before the account becomes active.
-   **Adding a sign-in method** while signed in requires recent
    authentication (re-enter password or MFA within the last 10
    minutes) plus verification of the new method.
-   **Removing a method** is allowed only if another verified method
    remains.
-   **Account merges** are platform-support procedures: audited,
    confirmed by both accounts' verified channels.

## 3. Registration and onboarding flows

### 3.1 Registration (all adults)

1.  Collect the full name, an email and/or phone, and a password (or
    Google sign-in).
2.  Record two policy acceptances: Terms of Service and Privacy Policy
    (with versions), and the 18+ age declaration. These are separate
    rows in `policy_acceptance`.
3.  Verify a contact: an email link or code, or an SMS code. The
    account is active only after one contact is verified.
4.  The account has **no memberships**: it can see nothing about any
    school.

### 3.2 Staff invitation

1.  An administrator creates the staff record and an invitation to the
    staff member's email or phone, with proposed roles and scope.
2.  The invitee registers or signs in, then accepts.
3.  On acceptance:
    -   Create the membership (if needed).
    -   Create the role assignments.
    -   Link `staff_member.membership_id`.

### 3.3 Guardian invitation and linking

1.  The guardian record (with contact details) exists from the student
    import or creation. **Links to students are created by staff with
    `guardian.link`.**
2.  The school sends an invitation to the guardian's phone or email
    on record.
3.  The guardian accepts. Nurtura sets `guardian.user_id` and creates
    the membership.
4.  If the invitation is sent by SMS and the accepting user's verified
    phone differs from the target, the school is asked to confirm
    before the link takes effect.
5.  Invitation tokens are single-use, random (256-bit), expire in 7
    days, and are stored only as a hash.
6.  A self-registered parent without an invitation sees an empty state
    explaining how their school connects them. The school can search
    for that parent's verified contact and link them.
7.  **There is no endpoint that accepts a Student ID and creates a
    guardian link.**

### 3.4 Students under 18

-   **No student account, credential, portal, dashboard or sign-in path
    exists for anyone under 18.** The student record exists; nothing
    else.
-   Parents and guardians are the account holders for everything about
    the child: results, attendance, assignments, announcements, fees and
    messages all reach them through their own accounts.
-   **Exam sittings** run in school under the invigilator's authority,
    with an attempt token bound to an enrolled device
    ([14](14-examination-architecture.md)). The token is not a login and
    grants nothing outside that attempt.

### 3.5 Adult student accounts: activation at 18

**Lifecycle** (`people.student_account`, created only when activation
starts):

```mermaid
stateDiagram-v2
  [*] --> no_account: student enrolled (record only)
  no_account --> pending_activation: school management initiates, individually or in bulk, verified 18+
  pending_activation --> no_account: activation code expired or revoked
  pending_activation --> active: student redeems the code, age re-checked, sets own credentials
  active --> suspended: DOB corrected to under 18, or school or safeguarding action
  suspended --> active: school review
  active --> closed: student leaves and retention ends
```

**Eligibility.** All of these are checked by the server at initiation,
when the code is revealed, at redemption, and on every session
validation:

-   active enrolment
-   DOB recorded and verified (a staff attestation of how it was
    verified; it can be attested in bulk from admission records)
-   age 18 or over, computed in the tenant's timezone

Missing or under-18 ⇒ refused and audited.

**A. Individual activation (default).**

1.  An administrator with `student_account.activate` searches for the
    student (for example Chris), sees the eligibility result and starts
    the activation.
2.  Nurtura creates the account in `pending_activation` with a
    **one-time activation code** (high entropy, single use, stored only
    as a hash).
3.  **Controlled reveal:** when Chris is called into the office, the
    administrator opens *Present activation details*:
    -   a full-screen view showing only Chris's name, photo (to confirm
        identity), login ID and code
    -   it requires recent re-authentication
    -   it hides itself after 10 minutes
    -   **it can be shown once.** Showing it again requires issuing a
        new code, which revokes the old one.

    Chris copies the details down.
4.  An in-office code is valid for 24 hours.

**B. Bulk activation.**

1.  School management filters eligible students (for example all SSS 3
    students who are 18 or older), reviews the list and starts the
    activations in one job.
2.  Each student gets their **own** pending account and code. **Codes
    are never listed, exported or printed together.**
3.  Delivery for the batch is one of:
    -   **in-office queue:** students are called one at a time; each
        reveal shows one student only
    -   **guardian hand-over:** each code goes to that student's linked
        guardian (in-app plus SMS) to pass on
    -   **student contact:** each code goes to the student's own email
        or phone (personal, or a school-domain email the school issues),
        captured on the record beforehand

    Guardian and student-contact codes are valid for 7 days.

**Redemption** (`POST /auth/student-account/activate`):

1.  The student enters their login ID (school code + Nurtura Student ID,
    or school code + registration number) and the code.
2.  The server re-checks eligibility and age, then requires the student
    to:
    -   set their **own** password (or link Google)
    -   verify their own email or phone
    -   make the 18+ declaration and accept the policies
3.  The code is consumed. After 5 wrong attempts the activation locks
    and must be re-issued.
4.  From then on the student signs in like any adult, as an `app_user`
    with `account_kind = 'student_adult'`, linked through
    `people.student_account.user_id`.

**Recommendation:** a one-time code that only allows setting the
student's own credentials, rather than a temporary password. They do
the same job, but a code can't be used to browse the account, and it
leaves nothing reusable behind.

**Parents and the adult student's credentials** (rule: parents must not
use the adult student's credentials):

-   Only the student sets the password, and the code is single-use.
-   Sign-in alerts go to the student's own verified contact.
-   Parents keep their own accounts and never need the student's.
-   Nurtura cannot technically stop a student voluntarily sharing a
    password. The terms of use forbid it.

**What the adult student can access** (self scope, read-only unless
stated):

-   own attendance, results, report cards, assignments and
    announcements to their class
-   own exam *results*, never exam content outside a supervised review
    window
-   **fee status, amount payable, outstanding balance, statements and
    receipts** (decided)
-   opportunities relevant to them (P2): viewing only; guardian consent
    stays part of the process where required
-   no administrative functions
-   messaging the school: not enabled yet (conservative assumption,
    reversible: OD-20)

**Parents after activation.** Guardian links are unchanged:

-   Parents keep their access and keep receiving relevant notifications
    about the child while the child remains enrolled (rules in
    [07](07-async-and-integrations.md) §3.2).
-   Parents keep their consent responsibilities.

**Built to refine later without rebuilding:**

-   Activation methods and delivery channels are strategies selected by
    configuration.
-   Adult-student permissions are ordinary catalogue entries.
-   The account itself is the standard identity model (`app_user` plus
    sign-in methods), so new rules change configuration, not identity
    architecture.

**Audit:** every eligibility refusal, attestation, initiation (single
or batch), reveal, code issue, revocation, delivery, redemption,
failed attempt, age-gate denial, suspension and reinstatement writes an
audit event visible to the school.

**Age check on every authentication:**

| Account kind | Age source | Check |
|---|---|---|
| Adult (staff, parent, organiser) | 18+ declaration at registration | Declaration recorded and versioned. Nurtura cannot independently verify an adult's age (doc 08 §3.1). If credible information shows a holder is under 18, the account is suspended. |
| Student adult | School-recorded, staff-attested DOB | Re-evaluated at sign-in, at every token refresh and at session validation (cached for 60 seconds or less). If the DOB is corrected to under 18, sessions are revoked and the account suspended immediately. |
| Student under 18 | — | No account exists, so there is nothing to authenticate. Activation is refused at every step. |

## 4. Sessions and tokens

### Decision: opaque server-side sessions, not JWTs

**Why:**

-   Instant revocation (password reset, lost phone, "sign out all").
-   A session list users can see.
-   No signed-token key management.

The cost is one session lookup per request, cached in Valkey.

**Alternative considered:** short-lived JWT access tokens with refresh
tokens. Fewer lookups, but revocation lags by the token lifetime, and
the claims go stale when roles change (common in schools at the start
of a term).

| Client | Mechanism |
|---|---|
| Web (school app, platform console) | `__Host-` cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, holding an opaque session ID. CSRF protection by checking `Origin`/`Sec-Fetch-Site` on state-changing requests plus a synchronizer token for forms. |
| Mobile | Opaque access token (15 minutes) plus a rotating refresh token (30 days, sliding), stored in `expo-secure-store`. **Refresh reuse detection:** reusing an old refresh token revokes the whole token family. |
| CBT device (P1) | Attempt token issued when an invigilator starts an attempt. Bound to one attempt and one enrolled exam device, optionally restricted to the campus's IP ranges. Valid only for `/v1/cbt/attempts/{id}` and only until the review period closes (or the examination ends when there is no review). See [14](14-examination-architecture.md). |

-   Tokens are 256-bit random values. Only SHA-256 hashes are stored.
-   **Idle timeouts:** web 12 hours; privileged roles 30 minutes.
-   **Absolute lifetime:** 30 days for mobile parents.
-   Password reset, MFA changes and contact changes revoke all other
    sessions.

### 4.4 MFA and step-up

-   **TOTP plus 10 single-use recovery codes.** Passkeys (WebAuthn) in
    P1, recommended for privileged users.
-   **MFA is mandatory** for proprietors, principals, administrators,
    bursars and all platform staff. Enforced at sign-in with a policy
    grace period during onboarding.
-   **Step-up** (fresh MFA within 5 minutes) is required for:
    -   changing school bank account details
    -   reversing a payment
    -   writing off a balance
    -   changing role assignments
    -   exporting all school data
    -   approving a support-access grant
-   **SMS is not an MFA factor for privileged roles** (SIM-swap risk).
    It is allowed only for verification and recovery for parents.

### 4.5 Abuse protection

| Threat | Control |
|---|---|
| Credential stuffing | Per-IP and per-identifier rate limits; progressive delay; breached-password check (k-anonymity) at set and change |
| SMS pumping / toll fraud | OTP only to Nigerian numbers by default (other country codes allowlisted per tenant); per-number, per-IP and global daily caps; CAPTCHA after anomalies; alert on spend spikes |
| Account enumeration | Uniform responses and timing for "account not found" vs "wrong password" and for recovery requests |
| Recovery takeover | Recovery only via verified channels; notify all channels; for privileged users, recovery still requires MFA or a recovery code |
| Session theft | `HttpOnly` cookies; refresh rotation with reuse detection; new-device notifications; session list with revoke |

## 5. Authorisation model (TD-09)

**Recommend:** RBAC with scoped assignments, plus relationship-based
checks, evaluated in one in-process policy service.

**Building blocks:**

1.  **Permission catalogue (in code):** the complete list of
    permission keys, each with a description, risk level and allowed
    scope types. It is versioned with the code. Roles reference these
    keys, and CI fails on an unknown key.
2.  **Roles (data):** system roles are seeded. Custom roles per tenant
    (P1) can combine catalogue permissions but cannot exceed the
    creator's own permissions.
3.  **Role assignments:** membership + role + scope (`tenant` |
    `campus` | `boarding_house`), with validity dates.
4.  **Relationships (data owned by domain modules):**
    -   `academic.teacher_assignment`: which classes and subjects a
        teacher covers.
    -   `people.student_guardian` (plus its permission flags): which
        students a parent may see and act for.
    -   `support_access_grant`: which tenant a platform agent may
        temporarily access.

**Evaluation:**

```
allowed(principal, permission, resource) =
  ∃ role_assignment active today
      with permission ∈ role.permissions
      and resource.campus ∈ assignment.scope
  AND relationship_condition(permission, principal, resource)   // only for permissions marked relationship-scoped
```

Relationship conditions:

-   **Teacher-scoped permissions** (for example `attendance.mark`)
    require a current `teacher_assignment` covering the class group
    (and subject, where relevant).
-   **Parent permissions** come only from active `student_guardian`
    links with the matching flag (`can_view_fees` and so on). Parents
    have no role assignment rows. A guardian link *is* the grant, which
    keeps a single source of truth.

**Alternatives considered:**

-   **OpenFGA or SpiceDB (Zanzibar-style):** powerful, but another
    service to run and keep in sync with domain data.
-   **Casbin, CASL:** generic engines that still need our scope
    resolution.

We may revisit if custom policies become complex in P2+. The policy
service is a single interface, so it can be swapped later.

**Trade-off:** authorisation logic lives in our code. It must be
exhaustively tested (permission matrix tests are generated from the
catalogue, see [10](10-testing-strategy.md)).

## 6. Permission catalogue (initial)

Grouped by module. **R** = relationship-scoped (teacher assignment or
guardian link required).

| Area | Permissions |
|---|---|
| School | `school.settings.manage`, `campus.manage`, `academic_structure.manage`, `roles.assign`, `data.export_all` |
| Students | `student.view`, `student.create`, `student.edit`, `student.view_sensitive`, `student.manage_sensitive`, `student.transfer`, `student.promote`, `student.verify_age`, `student_account.activate`, `student_account.suspend`, `guardian.view`, `guardian.manage`, `guardian.link` |
| Staff | `staff.view`, `staff.manage`, `staff.attendance.manage` (P1), `leave.approve` (P1) |
| Attendance | `attendance.mark` (R), `attendance.view` (R for teachers), `attendance.correct`, `attendance.configure`, `boarding.roll_call` (R: house) (P1), `exeat.approve` (P1) |
| Teaching | `assignment.create` (R), `assignment.view` (R), `assignment.record_submission` (R), `lesson_plan.submit` (R) (P1), `lesson_plan.review` (P1) |
| Grading | `scores.enter` (R), `results.submit` (R: class teacher), `results.approve`, `results.publish`, `results.correct_after_publish`, `grading.configure`, `report_card.comment` (R) |
| Fees | `fees.view`, `fees.configure`, `fees.invoice`, `fees.discount_approve`, `fees.evidence_review`, `fees.confirm_payment`, `fees.reverse_payment`, `fees.write_off`, `fees.bank_accounts.manage`, `fees.term_close` |
| Communication | `announcement.draft`, `announcement.publish`, `announcement.publish_emergency`, `conversation.participate` (R), `conversation.oversee`, `meeting.manage` |
| Development (P1) | `observation.create` (R), `observation.view` (R), `recognition.manage` |
| Exams (P1) | `exam.author`, `exam.schedule`, `exam.invigilate`, `exam.mark_theory` (R), `examprep.view_cohort` |
| Opportunities (P2) | `opportunity.view`, `opportunity.nominate`, `opportunity.submit` |
| Insights | `reports.view_school`, `reports.view_campus`, `assistant.use` (P2) |
| Billing | `subscription.view`, `subscription.manage` |
| Support | `support.ticket.create`, `support.ticket.view_school`, `support.access.approve` |
| Audit | `audit.view` |
| Parent (implicit via guardian link) | `child.view_profile`, `child.view_attendance`, `child.view_assignments`, `child.acknowledge_assignment`, `child.view_results` (flag), `child.view_fees` (flag), `child.submit_payment_evidence` (flag), `child.give_consent` (flag), `child.message_staff` |
| Adult student (implicit via self link, after activation) | `self.view_attendance`, `self.view_results`, `self.view_report_cards`, `self.view_assignments`, `self.view_announcements`, `self.view_exam_results`, `self.view_fees`, `self.view_opportunities` (P2; guardian consent still applies) |

## 7. Permission matrix (default system roles)

Legend: **●** allowed within the role's scope; **◐** allowed only for
assigned classes/subjects (teachers), own house (boarding) or own
records; **–** not allowed. Default scope is shown in the header. A
school can grant a role at a wider or narrower scope.

| Permission | Proprietor (school) | Principal / Head (campus) | Vice Principal (campus) | Administrator (campus) | Bursar (campus) | Class Teacher (campus) | Subject Teacher (campus) | Invigilator (campus) | Boarding Staff (house) |
|---|---|---|---|---|---|---|---|---|---|
| school.settings.manage / campus.manage | ● | – | – | ◐ settings only | – | – | – | – | – |
| academic_structure.manage | ● | ● | ● | ● | – | – | – | – | – |
| roles.assign | ● | ● (≤ own) | – | ● (≤ own) | – | – | – | – | – |
| data.export_all | ● (step-up) | – | – | – | – | – | – | – | – |
| student.view | ● | ● | ● | ● | ● (billing fields) | ◐ | ◐ | ◐ (sitting roster) | ◐ |
| student.create / edit / transfer / promote | ● | ● | ● | ● | – | – | – | – | – |
| student.view_sensitive | ● | ● | ● | – | – | ◐ (support notes only) | – | – | ◐ (medical only) |
| guardian.manage / guardian.link | ● | ● | – | ● | – | – | – | – | – |
| student.verify_age (DOB attestation) | ● | ● | ● | ● | – | – | – | – | – |
| student_account.activate (individual and bulk) / suspend | ● | ● | – | ● (activate only) | – | – | – | – | – |
| staff.view / staff.manage | ● / ● | ● / ● | ● / – | ● / ● | ● / – | – | – | – | – |
| attendance.mark | – | ● | ● | ● | – | ◐ | ◐ (periods) | – | – |
| attendance.view | ● | ● | ● | ● | – | ◐ | ◐ | – | ◐ |
| attendance.correct | – | ● | ● | ● | – | ◐ (same day) | – | – | – |
| boarding.roll_call / exeat.approve | – | ● | ● | – | – | – | – | – | ◐ |
| assignment.create / record_submission | – | ● | ● | – | – | ◐ | ◐ | – | – |
| scores.enter | – | – | – | – | – | ◐ | ◐ | – | – |
| results.submit | – | – | – | – | – | ◐ | – | – | – |
| results.approve / publish | ● | ● | ● | – | – | – | – | – | – |
| results.correct_after_publish | – | ● (reason) | – | – | – | – | – | – | – |
| grading.configure | ● | ● | – | ● | – | – | – | – | – |
| fees.view | ● | ● | – | – | ● | – | – | – | – |
| fees.configure / invoice | ● | – | – | – | ● | – | – | – | – |
| fees.evidence_review / confirm_payment | – | – | – | – | ● | – | – | – | – |
| fees.reverse_payment / write_off | ● (step-up) | – | – | – | ● (step-up, reason) | – | – | – | – |
| fees.bank_accounts.manage | ● (step-up + 2nd approver) | – | – | – | ● (proposes) | – | – | – | – |
| announcement.draft | ● | ● | ● | ● | ● | ◐ (own class) | ◐ | – | ◐ |
| announcement.publish | ● | ● | ● | ● | – | ◐ (own class, if school allows) | – | – | – |
| announcement.publish_emergency | ● | ● | ● | – | – | – | – | – | – |
| conversation.participate | ● | ● | ● | ● | ● (fees topics) | ◐ | ◐ | – | ◐ |
| conversation.oversee | ● | ● | ● | – | – | – | – | – | – |
| observation.create / view (P1) | – / ● | ● | ● | – | – | ◐ | ◐ | – | ◐ |
| exam.schedule / exam.invigilate (P1) | – | ● | ● | ● | – | – | – | ● / ● | – |
| opportunity.nominate (P2) | ● | ● | ● | – | – | – | – | – | – |
| reports.view_school / view_campus | ● / ● | – / ● | – / ● | – / ● | ◐ finance | – | – | – | – |
| subscription.view / manage | ● / ● | – | – | – | – | – | – | – | – |
| support.ticket.create | ● | ● | ● | ● | ● | ● | ● | – | ● |
| support.access.approve | ● (step-up) | ● (step-up) | – | – | – | – | – | – | – |
| audit.view | ● | ● | – | – | ◐ finance | – | – | – | – |

**Parent / Guardian** (relationship-scoped, per linked child and link
flags):

-   view profile, attendance, assignments, announcements for the child's
    audiences, results (flag), fees and statements (flag)
-   acknowledge assignments
-   submit payment evidence (flag)
-   give or withdraw consent (flag)
-   message the child's class and subject teachers and the school office
-   view the child's supervised ExamPrep and mock results (scores and
    topic analytics, never question content)
-   receive an adult child's activation code to pass on, when the school chooses that delivery method (§3.5)

Parents can never see other children, staff lists, or anything not
listed here. Parent access and consent responsibilities continue after
the child turns 18 while the child is enrolled, unless the school
changes them (an audited decision).

**Adult student** (after activation; self-scoped): read-only access to
their own records and fees as listed in §3.5. No access to other
students, no administrative functions, no messaging yet (OD-20), no
exam content outside a supervised review window.

**Notes the product owner should confirm:**

1.  **Separation of duties in finance.** The bursar confirms payments.
    Reversals and write-offs need step-up and a reason. Bank-account
    changes need a second approver (proprietor). Is a second approver
    also required for reversals above a threshold?
2.  **The proprietor does not mark attendance or enter scores by
    default.** These are operational roles. A school can assign extra
    roles.
3.  **Teachers' access to sensitive notes is limited to learning-support
    notes** for their own classes. Medical notes go to boarding and
    leadership only.
4.  **`conversation.oversee`** lets leadership read parent–teacher
    conversations for safeguarding. This must be disclosed to parents
    in the privacy notice.

## 8. Platform staff realm (TD-08)

-   Platform staff (support agents, moderators, billing administrators,
    platform administrators) authenticate through **Nurtura's company
    identity provider** (OIDC SSO with hardware-key MFA) into the
    platform console only.
-   They are stored in `platform.platform_user`, never in
    `identity.app_user`, and **cannot hold school memberships** with
    the same identity.
-   Access to tenant data requires a `support_access_grant`:
    -   It is tied to a ticket and states the reason, scope (which
        modules, read-only or diagnostic actions) and expiry (default
        4 hours, maximum 72).
    -   It is **approved by a school user** with
        `support.access.approve`, except for documented emergencies,
        which are flagged for review.
    -   The school sees all its active and past grants.
-   **Why:** the PRD requires platform and school staff to be separate
    trust domains. A shared user table makes privilege mistakes easy.
-   **Trade-off:** two authentication paths to maintain. The platform
    path is small and uses the company identity provider.
