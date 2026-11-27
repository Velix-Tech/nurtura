# 08 — Security, Privacy, Audit and Child Safeguarding Architecture

Nurtura holds children's records. Security and safeguarding are part of
the architecture, not a phase of their own. Legal points below are
engineering assumptions to be confirmed by counsel (open decision
OD-09).

## 1. Threat model (top threats)

| # | Threat | Impact | Primary controls |
|---|---|---|---|
| T1 | Cross-tenant data leak (bug, missing filter) | Severe | RLS that fails closed; composite foreign keys; isolation test suites; tenant-aware caches and storage keys (doc 04) |
| T2 | Parent sees another family's child | Severe | Relationship-scoped authorisation; staff-only linking; Student ID not a credential; generated permission tests |
| T3 | Account takeover (credential stuffing, SIM swap, Google linking abuse) | High | Verified-only linking; MFA for privileged roles; no SMS MFA for privileged roles; rate limits; new-device alerts (doc 05) |
| T4 | Insider misuse (staff browsing records, platform staff curiosity) | High | Least privilege; sensitive-read audit; support-access grants approved by the school; audit visible to the school |
| T5 | Fee fraud: bank-detail swap shown to parents; fake confirmations; silent reversals | High | Step-up MFA and dual approval for bank details; notify all finance users and the proprietor; evidence ≠ payment; append-only ledger; reversal reasons; reconciliation |
| T6 | Grooming or unsafe contact with minors | Severe | No access for anyone under 18; no organiser–student channel; adult-only conversations scoped to the child; reporting; leadership oversight (§5) |
| T12 | Student-account activation abuse: an activation code reaches the wrong person, codes leak in bulk, or a wrong DOB lets a minor in | High | No account before activation; eligibility and age re-checked at every step and on every request; DOB attestation; one-time reveal for a single student; codes never listed together; single-use codes with attempt lock; DOB corrections revoke sessions; all steps audited ([05](05-identity-and-access.md) §3.5) |
| T13 | Examination integrity: home access, re-opening finished papers, answer leaks, timing manipulation | High | Server-authoritative timing; invigilator-started attempts on enrolled devices; IP allowlists; review after sitting close; terminal closure; audit ([14](14-examination-architecture.md)) |
| T7 | Malicious uploads (malware, polyglots, XSS through files) | Medium | Presigned uploads; type and size allowlist; magic-byte check; ClamAV; files served from a separate domain with `Content-Disposition: attachment` where relevant |
| T8 | Injection (SQL, XSS, prompt injection for the AI) | High | Parameterised queries only (Drizzle); output encoding in React; strict CSP; AI tools allowlisted, content treated as data |
| T9 | Data loss or ransomware | Severe | Multi-AZ; PITR; cross-account backup copies; Object Lock for audit archives; tested restores |
| T10 | Supply-chain compromise | High | Lockfiles; pinned versions; Renovate with review; `npm audit`/OSV in CI; provenance on builds; minimal base images |
| T11 | Notification abuse (SMS pumping, spam broadcasts) | Medium | OTP caps; broadcast permissions; per-tenant send caps; approval workflow for school-wide messages (configurable) |

## 2. Security controls by layer

| Layer | Controls |
|---|---|
| Edge | CloudFront + WAF (managed rule sets, rate rules, bot control on auth endpoints); TLS 1.2+ with HSTS (preload after stabilisation) |
| Application | Input validation by schema; authorisation middleware; CSRF defence for cookie sessions; security headers (CSP without `unsafe-inline`, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`); no secrets in client bundles |
| Data | Encryption at rest (RDS and S3 with KMS); field-level encryption for sensitive notes and bank account numbers (TD-18); TLS to the database; least-privilege database roles (doc 04 §2) |
| Secrets | AWS Secrets Manager; rotation for database credentials; no secrets in repositories (secret scanning in CI and pre-commit) |
| Infrastructure | Private subnets; no public database; egress through NAT with allowlisted provider domains where feasible; IAM roles per service; infrastructure as code reviewed in PRs |
| Operations | Centralised logs with PII redaction; alerts on authentication anomalies, RLS-denied writes, reconciliation failures and break-glass use; incident runbooks |

### TD-18: Field-level encryption for the most sensitive fields

**Recommend:** encrypt these with **envelope encryption** before
writing them to the database:

-   `student_sensitive_note.content` (medical, learning-support,
    safeguarding)
-   Bank account numbers
-   TOTP secrets

Each tenant has a data key, wrapped by KMS, cached briefly in memory.
The ciphertext and a key reference are stored.

**Why:** database snapshots, replicas, exports or a mis-scoped query
then never expose these fields in clear text, and access requires the
code path that also writes the audit event.

**Alternatives considered:** `pgcrypto` (keys pass through SQL and can
leak into logs); encrypting everything (breaks search and indexing,
little gain).

**Trade-off:** encrypted fields can't be searched or sorted, which is
acceptable for these fields. KMS latency and cost are mitigated by
caching data keys.

## 3. Privacy architecture (NDPA 2023)

| Principle | Implementation |
|---|---|
| Roles | The **school is the data controller** for school records. **Nurtura is the processor** for school data, and the controller for its own account data (adult users' credentials) and platform operations. A data processing agreement with every school. To be confirmed by counsel. |
| Minimisation | Collection is limited to defined fields per purpose. No student contact details. Optional fields are clearly optional. Analytics events carry IDs, not names. |
| Lawful basis and consent | Consent is recorded where it is the basis (opportunities, photo publication, portfolio sharing) in `people.consent_record`, append-only with withdrawal. Other processing relies on the school's contract or legitimate basis, documented by the school. |
| Transparency | Privacy notice versions accepted at registration. Parents are told about leadership oversight of conversations and about support access. |
| Data subject rights | Access and export per child for guardians (P1 self-service, P0 via the school); correction through the school; deletion through the school, subject to retention law. Audit records keep the evidence. |
| Retention | Each table or file has a retention class (for example `academic_record`: long-term; `attendance_raw`: N years; `notification_delivery`: 18 months; `payment_evidence`: N years after term close; `sessions`: 90 days). The `retention.apply` job enforces them. **Actual periods are open decision OD-11.** |
| Cross-border transfer | Hosting region decision (OD-08). If data is hosted outside Nigeria, rely on the NDPA's transfer mechanisms with documented safeguards. Cell architecture allows Nigerian hosting later. |
| Breach response | Incident runbook; regulator notification within the statutory window (the NDPA requires prompt notification of notifiable breaches, believed to be 72 hours; confirm with counsel); school notification; forensic logging retained. |
| DPIA | A data protection impact assessment before pilot, and again before Opportunities (P2) and the AI assistant (P2). |

### 3.1 NDPA implications of the age and parent-representative model

Below are engineering observations for legal review. **This arrangement
does not by itself guarantee compliance**, and every point needs
confirmation by counsel (OD-09).

1.  **Children's data and parental consent.** The NDPA 2023 has
    specific provisions on processing the data of children (believed to
    be section 31). They require consent from a parent or guardian
    where consent is the lawful basis, and appropriate means of
    verifying age and parental authority.
    -   **Design support:** guardians are linked by the school, not
        self-asserted. Consent is recorded per purpose and can be
        withdrawn.
    -   **Legal review:** which processing relies on consent and which
        on the school's legal obligations or contract; whether a
        school-recorded DOB plus staff attestation is a sufficient "age
        verification" mechanism.
2.  **Age verification of adult users.** For parents and staff, Nurtura
    relies on a declared 18+ and cannot independently verify age.
    -   **Legal review:** whether that is proportionate, or whether
        some roles need stronger checks.
3.  **The adult student's rights after 18.** At 18 the student is a
    data subject in their own right. Continued parent access to their
    results and records, which the product owner wants by default,
    needs a lawful basis.
    -   **Possible bases:** the school's policy with the adult's notice;
        the adult's consent; legitimate interest of the fee-paying
        guardian.
    -   **Legal review:** the basis, the notice wording, and whether the
        adult may object, and what happens then. The design supports a
        school-controlled, audited change to guardian access.
4.  **Identity documents.** When staff verify age from a birth
    certificate or ID, Nurtura records only that the document was
    sighted and by whom, not a copy (data minimisation).
    -   **Legal review:** whether a copy must be retained.
5.  **Activation by the school, and the guardian's role for an
    adult.** School management activates adult-student accounts.
    Guardians keep consent responsibilities and notifications while
    the student is enrolled (product decision).
    -   **Legal review:** whether guardians must be notified of an
        activation; whether guardian consent can be required for an
        adult's participation (the adult may need to consent
        themselves); the lawful basis for continued guardian
        notifications. Tracked as legal item L1
        ([13](13-risks-and-open-decisions.md) §3). It gates the
        release of M9, not the build.
6.  **Retention of examination content and attempts.** How long
    answers, review logs and audit records are kept falls under OD-11.

## 4. Audit architecture

**What is audited** (written in the same transaction as the change):

-   **Authentication events:** sign-in, failure bursts, MFA changes,
    identity linking, recovery, session revocation.
-   **Access changes:** role assignments, guardian links, invitations,
    support-access grants.
-   **Student records:** create, edit, transfer, promotion,
    withdrawal; **every read** of sensitive notes.
-   **Attendance:** submission; every correction (also in
    `attendance_correction`).
-   **Grading:** score changes after submission; approvals,
    publication, reopening.
-   **Finance:** every journal posting, payment confirmation, reversal,
    write-off, discount, bank-account change, term close.
-   **Communication:** publications, retractions, conversation reports,
    oversight reads.
-   **Exports and bulk downloads.**
-   **Platform staff:** everything done under a support-access grant.

**Event shape:**

-   Who (actor ID, type, role snapshot), where (tenant, campus).
-   What (action, entity type and ID), why (reason, mandatory where
    the PRD requires one).
-   Changes: a before/after diff with redaction rules that drop
    secrets, hash contact values and never store sensitive note text.
-   Request ID, IP and user agent.

**Integrity:**

-   `audit.audit_event` is append-only (grants plus trigger) and
    partitioned monthly.
-   Daily, closed partitions are exported to an **S3 Object Lock**
    (compliance-mode) bucket in a separate account, with a per-day
    SHA-256 manifest.
-   This gives tamper-evidence without inventing hash chains in the
    hot path.

**Visibility:**

-   Schools see their own audit trail (`audit.view`), including
    platform-staff access to their data.
-   Platform staff see platform-level audit only.

## 5. Child safeguarding architecture

The rules come from PRD §4.3, §4.8, §4.12 and §4.13. The table shows
how the architecture *enforces* them rather than merely allowing them.

| Safeguarding rule | Enforcement |
|---|---|
| No access under 18 | No student account exists before activation at 18 (database constraints forbid a login before redemption); the only student-related auth endpoint (activation redemption) re-checks age and refuses anyone under 18; the age is re-evaluated on every session validation; CI suites prove no session can be created for anyone under 18 ([10](10-testing-strategy.md) §5) |
| Parents are the digital representatives | Every notification and message about a student under 18 is addressed to guardians. Guardian access continues after 18 unless the school changes it (audited). |
| No organiser–student contact | Organiser endpoints live only on the platform API. There is no data path from organisers to students or guardians. Organisers receive a frozen `nomination_share` containing only consented fields, never contact details. There is no messaging entity that can include an organiser and a guardian or student. |
| Adult-only, child-scoped conversations | `conversation.student_id` is required. Participants are limited to that child's linked guardians and staff with a current relationship to the child (class or subject teacher, leadership, office). No staff-to-student channel exists. Group chats between parents are out of scope. |
| Oversight and reporting | Any participant can report a conversation (freezes and escalates it). Leadership `conversation.oversee` (disclosed). Messages are immutable; moderation hides but never deletes. |
| Communication hours | Configurable hours (P1). Messages outside hours are queued for staff and parents are told. |
| Supervised exams only | CBT and ExamPrep attempts can only be started in school by an invigilator with `exam.invigilate`, on enrolled devices. Attempt tokens are bound to one attempt and device and expire when the review window closes. Closed attempts can never be reopened. Question content is never available outside the examination and review periods ([14](14-examination-architecture.md)). |
| Photos and public recognition | Photo publication and public recognition require a `photo_publication` or `public_recognition` consent. Default visibility is school-internal. Public leaderboards are off by default and opt-in per school and per child. |
| Sensitive information | Field-level encryption; narrow permissions; every read audited; never in notifications |
| Observations are not labels | Observation text is revisable with history. Templates and UI guidance discourage labels (PRD §4.10–4.11). An optional "language check" warns on listed demeaning terms (no AI needed). |
| AI and children (P2) | The assistant serves adults only. Tools return only authorised data. No diagnoses or predictions about children; policy checks on output. All tool calls audited. |
| Under-18 account holder discovered | Platform procedure: suspend the account, notify the school, review. Audited. |

## 6. Secure development lifecycle

-   **Design:** a security review of each new module's threat model and
    permissions before build (a short template in `docs/security/`).
-   **Code:** PR review (two reviewers for `identity`, `access`,
    `finance` and `kernel` tenancy code, enforced by CODEOWNERS); lint
    rules banning raw SQL string concatenation and `dangerouslySetInnerHTML`.
-   **CI:**
    -   Semgrep or CodeQL (SAST).
    -   OSV or `npm audit` (dependencies).
    -   gitleaks (secrets).
    -   Trivy (container images).
    -   IaC scanning (Checkov or tfsec).
    -   RLS coverage test.
    -   Permission-matrix tests.
-   **Pre-pilot:** an external penetration test (web, mobile and API,
    including tenant-isolation attempts). Repeat yearly and before major
    launches (Opportunities, AI).
-   **Runtime:** dependency patch SLA (critical: 72 hours); incident
    response drills twice a year.
