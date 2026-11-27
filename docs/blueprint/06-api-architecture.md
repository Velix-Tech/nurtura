# 06 — API Architecture and Major Endpoints

## 1. TD-10: REST + OpenAPI, contract-first

**Recommend:**

-   A JSON REST API, versioned in the URL (`/v1`).
-   Contracts defined once as Zod schemas in `packages/contracts` using
    ts-rest.
-   OpenAPI 3.1 generated from those contracts.
-   The server validates against the same schemas; clients use the
    generated typed client.

**Why:**

-   One source of truth for request and response shapes (DRY).
-   Mobile, web and future integrators all consume plain HTTP.
-   OpenAPI documentation comes for free.
-   HTTP caching, CDN and standard tooling work.

**Alternatives considered:**

-   **GraphQL:** flexible reads, but authorisation per field and
    resolver is harder to audit, query costs are harder to bound, and
    caching is harder.
-   **tRPC:** excellent DX inside TypeScript, but not friendly to
    non-TypeScript consumers and not OpenAPI-first.

**Trade-off:** some screens need several calls. Mitigated by
purpose-built endpoints for heavy screens (for example
`GET /dashboard/teacher`) rather than generic over-fetching.

## 2. Conventions

| Topic | Convention |
|---|---|
| Base URLs | School API `https://api.nurtura.app/v1`; platform API `https://platform-api.nurtura.app/v1` (separate host, separate auth); webhooks `https://api.nurtura.app/webhooks/{provider}` |
| Tenant | **School ID in the path:** `/v1/schools/{schoolId}/...`. It is explicit, shows in logs and traces, supports multi-school users without hidden state, and is easy to authorise. |
| Campus | Not in the path. Lists accept `?campusId=`; creates carry `campusId` in the body; single resources are addressed by ID and authorised against their campus. |
| Cross-school | `/v1/me/...` (children across schools, notifications inbox, profile) |
| Naming | Plural nouns, kebab-case paths, camelCase JSON |
| Actions | Domain actions are sub-resources with POST: `/payments/{id}/reversals`, `/results/batches/{id}/approval`. No generic `PATCH status`. |
| IDs | UUIDv7 strings. Human IDs (Student ID, receipt number) are separate fields. |
| Pagination | Cursor-based: `?limit=50&cursor=…` → `{ data, nextCursor }`. `limit` maximum 200. |
| Filtering / sorting | Explicit allowlisted parameters per endpoint (`?status=active&sort=-createdAt`) |
| Concurrency | Mutable resources return an `ETag` (version). Updates require `If-Match`, otherwise `428`. On mismatch: `412` with the current version. |
| Idempotency | `Idempotency-Key` header **required** on POSTs that create or confirm (payments, invoices, assignments publish, attendance submit, broadcasts). Stored 24 hours. A replay returns the original response. Same key with a different body: `422`. |
| Errors | RFC 9457 `application/problem+json`: `type`, `title`, `status`, `detail`, `code` (stable machine code such as `fees.payment_already_confirmed`), `errors[]` for field validation, `requestId` |
| Long operations | `202 Accepted` plus a job resource: `GET /schools/{id}/jobs/{jobId}` (imports, bulk invoicing, report-card generation, exports) |
| Time | ISO 8601 UTC for instants; `YYYY-MM-DD` for school dates |
| Money | `{ "amountMinor": 2500000, "currency": "NGN" }` |
| Rate limits | `429` with `Retry-After`. Draft `RateLimit-*` headers. |
| Client versions | Mobile sends `X-Nurtura-Client: mobile/1.4.2`. The API can answer `426 Upgrade Required` below a minimum supported version. |
| Versioning | Additive changes within `/v1`. Breaking changes go to `/v2` with at least 6 months' overlap. `Deprecation` and `Sunset` headers. |
| Capabilities | A restricted or unavailable capability returns `403` with `code: capability.restricted_overdue` or `capability.not_available`, so the UI can explain why |
| Privacy | Personal data only in response bodies, never in URLs (except opaque IDs). Search terms are POST bodies when they contain names or phone numbers. |

## 3. Major endpoints

Notation: **Perm** is the required permission (see
[05](05-identity-and-access.md)); **Idem** marks endpoints that require
an idempotency key. All paths below `/v1` unless noted. "School" means
`/schools/{schoolId}`.

### 3.1 Authentication and self (P0)

| Method & path | Purpose | Notes |
|---|---|---|
| POST `/auth/register` | Start registration (name, email/phone, password, policy acceptances) | Sends verification. Rate limited. |
| POST `/auth/verify` | Confirm an email or phone code | |
| POST `/auth/sign-in` | Email or phone + password | May return `mfa_required` with a challenge ID |
| GET `/auth/google/start`, GET `/auth/google/callback` | OIDC code + PKCE flow | Applies the linking rules |
| POST `/auth/mfa/verify` | TOTP or recovery code | |
| POST `/auth/refresh` | Rotate mobile refresh token | Reuse detection |
| POST `/auth/sign-out`, POST `/auth/sessions/{id}/revoke` | End sessions | |
| POST `/auth/recovery/start`, POST `/auth/recovery/complete` | Password recovery through a verified channel | Uniform responses |
| GET `/me` | Profile, verified identities, memberships | |
| POST `/me/identities`, DELETE `/me/identities/{id}` | Link or unlink a sign-in method | Recent authentication required |
| GET `/me/sessions` | Active sessions | |
| GET `/me/children` | All linked children across schools | One `inTenant` transaction per school |
| GET `/me/notifications`, POST `/me/notifications/{id}/read` | In-app inbox | |
| GET `/invitations/{token}`, POST `/invitations/{token}/accept` | Staff or guardian invitation | Token single-use |
| POST `/auth/student-account/activate` (P0, M9) | Adult student redeems an activation code (login ID + one-time code) | Re-checks eligibility and age (18+); denies and audits if under 18; locks after 5 failed attempts; then the student sets their own credentials and verifies their own contact ([05](05-identity-and-access.md) §3.5). The only student-related auth endpoint. It cannot be used by anyone under 18. |

### 3.2 School configuration and structure (P0)

| Method & path | Perm |
|---|---|
| GET, PATCH School | `school.settings.manage` |
| GET, POST School`/campuses`, PATCH School`/campuses/{id}` | `campus.manage` |
| CRUD School`/sessions`, School`/terms`, School`/sections`, School`/levels`, School`/class-groups`, School`/subjects`, School`/subject-offerings` | `academic_structure.manage` (GET: any member with a relevant scope) |
| POST School`/sessions/{id}/rollover` | `academic_structure.manage`. Creates next-session class groups from the current ones (Idem, async job). |
| CRUD School`/teacher-assignments` | `academic_structure.manage` |
| GET, POST School`/roles`, POST School`/memberships/{id}/role-assignments`, DELETE …`/{assignmentId}` | `roles.assign` (cannot grant beyond own permissions) |
| GET School`/capabilities` | Any member. Effective capability states for this school (drives UI badges and restrictions). |

### 3.3 Students, guardians and staff (P0)

| Method & path | Perm | Notes |
|---|---|---|
| GET School`/students?campusId&classGroupId&status&q` | `student.view` (scoped) | `q` uses trigram search |
| POST School`/students` | `student.create` | Generates the Nurtura Student ID (Idem) |
| GET, PATCH School`/students/{id}` | `student.view` / `student.edit` | Sensitive fields are separate (below) |
| GET, POST School`/students/{id}/sensitive-notes` | `student.view_sensitive` / `student.manage_sensitive` | Every read is audited |
| POST School`/students/{id}/transfers` | `student.transfer` | Campus or class transfer |
| POST School`/promotions` | `student.promote` | Bulk promotion or repetition for a class group (preview, then commit; async) |
| POST School`/students/{id}/withdrawals` | `student.edit` | |
| GET, POST School`/guardians`, PATCH School`/guardians/{id}` | `guardian.view` / `guardian.manage` | |
| POST School`/students/{id}/guardian-links`, PATCH, DELETE `…/{linkId}` | `guardian.link` | Audited. Never accepts a Student ID as proof. |
| POST School`/guardians/{id}/invitations` | `guardian.manage` | Idem |
| GET, POST School`/staff`, PATCH School`/staff/{id}`, POST School`/staff/{id}/invitations` | `staff.view` / `staff.manage` | |
| POST School`/imports` (multipart) → GET School`/imports/{id}` (preview and errors) → POST School`/imports/{id}/commit` | `student.create` / `staff.manage` | Kinds: `students_guardians`, `staff`, `opening_balances` |
| GET School`/students/{id}/consents`, POST (guardian via `/me` path) | Staff view; guardian decides | Append-only |
| POST School`/students/{id}/dob-attestations` | `student.verify_age` | Records how the DOB was verified (no document copy stored) |
| GET School`/students/{id}/account` | `student.view` | Eligibility, account status, login ID, activation history (never codes) |
| GET School`/student-accounts/eligible?campusId&levelId` (M9) | `student_account.activate` | Students who are 18+ with a verified DOB and no active account |
| POST School`/students/{id}/account/activations` (M9) | `student_account.activate` | Individual activation. `{ deliveryMethod: in_person \| guardian \| student_contact, contact? }`. Refused under 18 or without a DOB attestation (Idem). Never returns the code in this response. |
| POST School`/student-accounts/activation-batches` (M9) | `student_account.activate` | Bulk: `{ studentIds \| filter, deliveryMethod }` → async job creating one activation per student. Codes are never returned in bulk. |
| POST School`/students/{id}/account/activations/{aid}/reveal` (M9) | `student_account.activate` + recent re-authentication | In-person delivery only. Returns that one student's login ID and code **once**. A second call is refused (re-issue instead). Audited. |
| POST …`/activations/{aid}/revocation`, POST School`/students/{id}/account/suspension` (M9) | `student_account.activate` / `student_account.suspend` | Reason required |

### 3.4 Attendance (P0; boarding P1)

| Method & path | Perm | Notes |
|---|---|---|
| GET School`/attendance/sessions?date&classGroupId` | `attendance.view` | |
| PUT School`/attendance/sessions/{classGroupId}/{date}/daily` | `attendance.mark` (R) | Creates or updates the open register with entries (Idem). The client sends `clientRecordedAt` and a client entry ID for offline sync. |
| POST School`/attendance/sessions/{id}/submission` | `attendance.mark` (R) | Locks the register; triggers the absence notification policy |
| POST School`/attendance/entries/{id}/corrections` | `attendance.correct` | `{ newStatus, reason }`. Reason required. Original is preserved. |
| GET School`/attendance/entries/{id}/history` | `attendance.view` | Original value, actor, timestamps, corrections, plus the "point-in-time record" disclaimer |
| GET School`/attendance/summaries?groupBy=student\|class\|campus&from&to` | `attendance.view` / `reports.view_*` | |
| P1: School`/boarding/houses`, `/boarding/roll-calls`, `/boarding/exeats` (+ `/approval`, `/departure`, `/return`) | `boarding.roll_call`, `exeat.approve` | |

**Example: mark the daily register**

```http
PUT /v1/schools/0193…/attendance/sessions/0193…cg/2026-11-25/daily
Idempotency-Key: 7f6c…
If-Match: "3"

{ "entries": [
    { "clientEntryId": "c1", "studentId": "0193…a", "status": "present",
      "clientRecordedAt": "2026-11-25T06:42:10Z" },
    { "clientEntryId": "c2", "studentId": "0193…b", "status": "absent", "note": "Parent called: fever" }
] }
→ 200 { "sessionId": "...", "status": "open", "version": 4,
        "entries": [{ "id": "...", "clientEntryId": "c1", "recordedAt": "2026-11-25T06:42:31Z", "recordedBy": {...} }] }
```

### 3.5 Assignments (P0)

| Method & path | Perm | Notes |
|---|---|---|
| POST School`/assignments` | `assignment.create` (R) | Creates a draft |
| PATCH School`/assignments/{id}` | `assignment.create` (R) | Drafts only |
| POST School`/assignments/{id}/notification-preview` | `assignment.create` | Renders the parent message per channel (length, template) |
| POST School`/assignments/{id}/publication` | `assignment.create` (R) | `{ channels, scheduleAt? }` (Idem). Snapshots recipients and requests notifications. |
| POST School`/assignments/{id}/retraction` | `assignment.create` (R) | Notifies a correction |
| GET School`/assignments/{id}/recipients` | `assignment.view` | Per student: delivery summary (sent, delivered, failed per channel), acknowledgement, submission. The four states are kept distinct. |
| PATCH School`/assignments/{id}/recipients/{studentId}` | `assignment.record_submission` | Submission status and feedback |
| POST `/me/children/{studentId}/assignments/{id}/acknowledgement` | Parent link | |

### 3.6 Grading and report cards (P0)

| Method & path | Perm |
|---|---|
| CRUD School`/grading-schemes`, School`/assessment-components` | `grading.configure` |
| GET School`/scores?subjectOfferingId&termId` (grid), PUT same (bulk upsert, If-Match per row) | `scores.enter` (R) |
| POST School`/result-batches/{classGroupId}/{termId}/submission` | `results.submit` (R) |
| POST …`/approval`, …`/publication`, …`/reopening` (reason) | `results.approve` / `results.publish` / `results.correct_after_publish` |
| POST School`/report-cards/generation` | `results.publish`. Async; freezes snapshots; produces PDFs. |
| GET School`/report-cards/{id}`, GET …`/pdf` (signed URL) | Staff scope or parent flag |
| POST School`/report-cards/{id}/comments` | `report_card.comment` (R) |

### 3.7 Fees (P0)

| Method & path | Perm | Notes |
|---|---|---|
| CRUD School`/fee-categories`, School`/fee-schedules` | `fees.configure` | |
| POST School`/invoice-runs` | `fees.invoice` | `{ termId, campusId, classGroupIds? }` → async job; previews totals before commit (Idem) |
| GET School`/invoices?studentId&termId&status`, GET School`/invoices/{id}` | `fees.view` / parent flag | |
| POST School`/invoices/{id}/voids` | `fees.invoice` | Reason. Posts a reversal. |
| POST School`/discount-awards` | `fees.discount_approve` | Posts a discount entry |
| POST `/me/children/{studentId}/payment-evidence` (multipart) | Parent flag | Status `submitted`. **Posts nothing.** |
| GET School`/payment-evidence?status=submitted` | `fees.evidence_review` | Bursar queue |
| POST School`/payment-evidence/{id}/rejection`, …`/clarification-request` | `fees.evidence_review` | |
| POST School`/payments` | `fees.confirm_payment` | Confirms a payment, with or without evidence. Requires a bank reference and the bank account. Posts the journal entry, allocates, issues the receipt (Idem). |
| POST School`/payments/{id}/reversals` | `fees.reverse_payment` + step-up | Reason required |
| POST School`/payments/{id}/reallocations` | `fees.confirm_payment` | Reverses and re-creates allocations |
| GET School`/students/{id}/statement?termId` | `fees.view` / parent flag | Lines derived from the journal, with a running balance |
| GET School`/receipts/{id}` (+ `/pdf`) | `fees.view` / parent flag | Reprints are marked |
| CRUD School`/bank-accounts` | `fees.bank_accounts.manage` + step-up + second approval | |
| POST School`/term-closes` | `fees.term_close` | |
| GET School`/finance/summaries?groupBy=campus\|class\|category&termId` | `fees.view` | |

**Example: confirm a payment**

```http
POST /v1/schools/0193…/payments
Idempotency-Key: 1b2e…

{ "studentId": "0193…a", "evidenceId": "0193…ev",
  "amount": { "amountMinor": 15000000, "currency": "NGN" },
  "method": "bank_transfer", "bankAccountId": "0193…ba",
  "bankReference": "FBN/TRF/88213", "receivedOn": "2026-11-24",
  "allocation": "auto" }
→ 201 { "payment": { "id": "...", "status": "confirmed" },
        "receipt": { "number": "BPS-LEK-2026-000418" },
        "allocations": [ { "invoiceLineId": "...", "amountMinor": 12000000 },
                         { "invoiceLineId": "...", "amountMinor": 3000000 } ],
        "studentBalance": { "amountMinor": 4500000, "currency": "NGN" } }
```

### 3.8 Communication and notifications (P0; extended P1)

| Method & path | Perm |
|---|---|
| POST School`/announcements`, PATCH (draft), POST …`/submission-for-approval`, …`/publication` (Idem), …`/retraction` | `announcement.draft` / `announcement.publish` / `announcement.publish_emergency` |
| GET School`/announcements/{id}/delivery` | Author or leadership |
| GET `/me/announcements` | Parents: announcements whose audience includes their children |
| POST School`/conversations` (`{ studentId, staffIds?, topic }`), GET School`/conversations`, POST …`/{id}/messages`, POST …`/{id}/escalation` (P1) | `conversation.participate` (R), parent link |
| POST School`/conversations/{id}/reports` | Any participant (safeguarding report) |
| CRUD School`/meetings` (+ attendees, action items, minutes approval) | `meeting.manage` |
| GET, PUT `/me/contact-preferences` | Self |

### 3.9 Support, subscription, files and audit (P0)

| Method & path | Perm |
|---|---|
| POST, GET School`/support/tickets`, POST …`/{id}/messages`, POST …`/{id}/reopen`, POST …`/{id}/satisfaction` | `support.ticket.create` / `support.ticket.view_school` |
| GET School`/support/access-grants`, POST …`/{id}/approval`, …`/revocation` | `support.access.approve` + step-up |
| GET School`/subscription`, GET School`/subscription/invoices`, GET School`/subscription/snapshots/{id}` (counted records) | `subscription.view` |
| POST School`/exports` (full export, async), GET School`/exports/{id}` | `data.export_all` + step-up. **Never restricted by subscription.** |
| POST School`/files` (upload intent → presigned PUT), POST School`/files/{id}/complete` | Any permission that needs an attachment. The file stays `pending` until the scan is clean. |
| GET School`/audit-events?entityType&entityId&actorId&from&to` | `audit.view` |

### 3.10 Later-phase API areas (designed now)

| Area | Phase | Shape |
|---|---|---|
| Admissions | P1 | School`/admissions/applications` (+ `/decision`, `/enrolment`) |
| Timetable, lesson plans | P1 | School`/timetable`, School`/lesson-plans` (+ `/review`) |
| Staff attendance and leave | P1 | School`/staff-attendance`, School`/leave-requests` (+ `/decision`) |
| Exams / CBT | P1 | School`/question-banks`, School`/exam-papers`, School`/exam-devices`, School`/exam-sittings` (+ opening and closing, invigilator-started attempts, extensions, device moves, voids, sitting report); CBT device: `/v1/cbt/attempts/{id}` (`GET`, `PUT /answers/{questionId}`, `POST /submission`, `GET /review` only while in review) using the device-bound attempt token. Full specification in [14](14-examination-architecture.md) §8 (milestone M15). |
| Adult student self-service | P0 (M9) | `/me/student-record` (attendance, results, report cards, assignments, exam results, **fees: status, amount payable, outstanding balance, statements, receipts**). Read-only. Opportunities view added in P2. |
| Development | P1 | School`/students/{id}/observations`, School`/recognitions`, School`/recognition-rules` |
| Opportunities | P2 | School`/opportunities` (catalogue filtered by eligibility), School`/nominations` (+ consent status, `/submission`); platform API for organisers and moderation |
| AI assistant | P2 | School`/assistant/conversations`, POST …`/messages` (streamed). The model calls allowlisted internal tools that reuse the same use cases and authorisation as the REST API. |
| Platform API | P0+ | `platform-api`: `/tenants`, `/tenants/{id}/campuses`, `/support/tickets`, `/billing/*`, `/organisers` (P2), `/opportunities/moderation` (P2), `/providers/health` |

### 3.11 Webhooks (inbound)

-   `/webhooks/sms/{provider}`, `/webhooks/whatsapp`,
    `/webhooks/email/{provider}`, `/webhooks/payments/{provider}` (P1,
    subscription only).
-   Signature verification per provider; replay protection
    (timestamp + event-ID dedupe table).
-   Acknowledge quickly (`200`) and process asynchronously through a
    job.
-   Unknown events are stored and ignored, never thrown.

## 4. API security checklist (applies to every endpoint)

1.  The schema validates every input. Unknown fields are rejected on
    writes.
2.  Authentication, then tenant context, then permission, then
    resource-level relationship check, in that order, in middleware and
    the use case. **No endpoint ships without a permission test.**
3.  Responses are mapped from explicit output schemas. Never return
    ORM rows, which avoids leaking columns such as `ciphertext`.
4.  Lists are always paginated and scoped.
5.  Uploads go through presigned URLs with a content-type and size
    allowlist. Nothing is served until scanned clean.
6.  Sensitive reads (`student.view_sensitive`, statements, exports)
    write audit events.
