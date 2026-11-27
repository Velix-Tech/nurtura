# 07 — Notifications, Background Jobs and Integrations

## 1. TD-11: Postgres-backed jobs and a transactional outbox

**Recommend:** Graphile Worker (a PostgreSQL-backed job queue that uses
`LISTEN/NOTIFY`), plus a `kernel.outbox` table written in the same
transaction as each business change.

**Why:**

-   **No dual-write problem.** The business change and "something must
    happen next" commit atomically. If the transaction rolls back, no
    job exists.
-   **No extra infrastructure.** Postgres is already highly available
    and backed up.
-   Comfortably handles thousands of jobs per second, far above our
    needs. Notification fan-out is batched (§3).

**Alternatives considered:**

| Option | Why not now |
|---|---|
| BullMQ (Redis) | Fast and popular, but Redis becomes a durable source of truth, and enqueueing is outside the database transaction (needs an outbox anyway) |
| SQS / SNS / EventBridge | Durable and managed, but a cloud-specific dependency and still needs the outbox. A good migration target if volume demands it. |
| Kafka | Event streaming far beyond current needs. Excluded by the PRD. |
| pg-boss | Equivalent choice. Graphile Worker was chosen for its throughput and job-key/queue features. Either is acceptable. |

**Trade-off:** queue load shares the primary database. We mitigate by:

-   Batching fan-out jobs.
-   Pruning completed jobs.
-   Watching queue depth.

The queue sits behind a `JobQueue` interface in Kernel, so moving to
SQS later changes one adapter.

**Flow:**

```mermaid
sequenceDiagram
  participant U as Use case (api)
  participant DB as PostgreSQL
  participant R as Outbox relay (worker)
  participant Q as Graphile Worker
  participant H as Handlers (worker)
  U->>DB: BEGIN, write business rows, INSERT outbox(event), COMMIT
  R->>DB: poll/LISTEN outbox where dispatched_at IS NULL (batch, SKIP LOCKED)
  R->>Q: add job per subscribed handler (job_key = event_id + handler) 
  R->>DB: mark dispatched
  Q->>H: run handler in inTenant(tenant_id)
  H->>DB: idempotent effect (unique keys)
```

**Guarantees:**

-   Delivery is at least once. Every handler must be idempotent: unique
    constraints on natural keys, or a processed-event record.
-   Ordering is per aggregate where it matters (job key and queue per
    entity), never globally.

## 2. Job catalogue

| Job | Trigger | Lane | Notes |
|---|---|---|---|
| `notify.plan` | Notification requested | by priority | Resolves audience → recipients → channels |
| `notify.send.{channel}` | Planned delivery | by priority | One provider call per delivery, or a provider batch |
| `notify.webhook.process` | Provider webhook | normal | Updates delivery status |
| `import.validate`, `import.commit` | Upload, commit | bulk | Batched; resumable by row |
| `finance.invoice_run` | Bursar starts a run | bulk | One transaction per student. Idempotent per (run, student). |
| `finance.reconcile` | Nightly 01:00 tenant time | maintenance | Invariant checks (doc 03 §8) |
| `grading.generate_report_cards` | Publication | bulk | Frozen snapshot, then PDF render (headless Chromium in its own worker pool) |
| `billing.snapshot` | Term start + N days | maintenance | Per tenant and campus |
| `billing.overdue_check` | Daily | maintenance | Warnings, grace, restriction transitions |
| `files.scan` | File upload complete | normal | ClamAV in its own container; marks clean or infected |
| `exports.build` | Export requested | bulk | Streams to object storage; signed link valid 24 hours |
| `reporting.refresh_views` | Schedule / events | maintenance | Read replica |
| `retention.apply` | Daily | maintenance | Deletes or anonymises per retention classes |
| `audit.archive` | Daily | maintenance | Ships closed partitions to Object Lock storage |
| `teaching.due_reminders` | Schedule | normal | Respects quiet hours |
| `exams.close_sittings` (P1) | Sitting end | high | Autosubmits expired attempts |

**Lanes** (separate worker pools, so bulk work never delays urgent
work):

1.  `critical`: sign-in and recovery OTPs, emergency announcements.
2.  `high`: user-visible confirmations (receipts), exam operations.
3.  `normal`.
4.  `bulk`: broadcasts, imports, invoice runs, PDFs.
5.  `maintenance`.

Each lane has per-tenant concurrency caps (fairness).

**Failure handling:**

-   Exponential backoff with jitter, and a maximum attempt count per
    job type.
-   A job that exhausts its retries moves to a **dead-letter** state,
    visible in the platform console with payload (redacted), error and
    a "retry" action.
-   A job that can't succeed (validation) fails fast without retries.

## 3. TD-12: Notification architecture

### 3.1 Pipeline

```mermaid
flowchart LR
  E[Domain event<br/>e.g. assignment_published] --> P[Owning module's<br/>notification policy]
  P -->|NotificationRequest:<br/>audience, template, priority, channels allowed| NQ[(notify.plan job)]
  NQ --> AR[Audience resolution<br/>class → students → guardians/staff]
  AR --> PR[Preferences, consent,<br/>quiet hours, school channel policy]
  PR --> N[(notification rows<br/>1 per recipient)]
  N --> D[(delivery rows<br/>1 per recipient × channel)]
  D --> W1[in-app: immediate]
  D --> W2[push]
  D --> W3[email]
  D --> W4[SMS]
  D --> W5[WhatsApp]
  W2 & W3 & W4 & W5 --> A[Provider adapters] --> X[Providers]
  X -->|webhooks| S[Status updates]
```

### 3.2 Rules

-   **In-app is always written.** Other channels follow the school's
    channel policy and the recipient's preferences and consent.
-   **Every notification about a student under 18 goes to the
    student's guardians**, never to the student. After activation at 18,
    the adult student also receives their own notifications, and
    guardians keep receiving theirs while the student is enrolled.
-   **Guardian communication lifecycle** (who still gets what after
    children leave). Every template has a `notification_class`:

    | Class | Examples | Who is eligible |
    |---|---|---|
    | `general` | Announcements, resumption dates, PTA notices, examination schedules, school events, general administrative updates | Guardians with **at least one linked child actively enrolled** in the announcement's audience (school, campus, section, class) |
    | `student_specific` | Attendance, assignments, results, fees, consent requests about one child | Guardians linked to that child **while the child is actively enrolled** |
    | `student_specific` + `post_enrolment_allowed` | WAEC/NECO or final results available, outstanding fees or administrative matter, a process still to complete (clearance, documents, transfer) | Guardians still linked to that child **after the child has left** |
    | `account` | Sign-in codes, security alerts | The account holder, always |

    -   Eligibility is evaluated **when the message is planned**, from
        current enrolments. When a parent's last child graduates,
        transfers or withdraws, general school communications stop
        automatically, without a manual unsubscribe.
    -   Specific, still-relevant messages about that child continue only
        through the templates flagged `post_enrolment_allowed`.
    -   The guardian link itself is not deleted when a child leaves. The
        parent keeps read access to the child's final records (report
        cards, statements) until the school ends the link or the
        retention rules apply (OD-11).
    -   Schools can extend the `post_enrolment_allowed` list. Nurtura
        ships the conservative set above.
-   **Guardians without app accounts** are first-class recipients
    through SMS or WhatsApp to the contact on record. This is essential
    in Nigeria, where many parents will never install the app.
-   **Channel strategy per template:**
    -   **all**: for example, emergency notices go to every channel.
    -   **first-success fallback**: for example push → WhatsApp → SMS
        for an assignment notice, falling back when the previous
        channel fails or is undeliverable within a timeout. This saves
        SMS cost.
-   **Delivery states are honest and distinct:** `queued` → `sent`
    (accepted by provider) → `delivered` (provider confirmed) → `read`
    (only where the channel reports it). Failures are `failed`
    (retryable), `undeliverable` (permanent) or `suppressed` (opt-out
    or quiet hours). **None of these is shown as "acknowledged".**
    Acknowledgement is a separate parent action (PRD §4.6).
-   **Idempotency:** `delivery.idempotency_key = hash(source_event,
    recipient, channel)`, unique. A retried plan never double-sends.
-   **Templates:**
    -   Versioned, per channel, per locale, with variables.
    -   WhatsApp templates are pre-approved through the WhatsApp
        Business Platform. Their approval status is tracked; an
        unapproved template means the channel is skipped and the
        fallback used.
    -   SMS templates are length-checked; Unicode doubles segment cost.
-   **Quiet hours:** a school default (for example 21:00–06:30) plus
    personal settings. Emergency and OTP messages ignore quiet hours.
-   **Cost tracking:** each delivery records provider cost, rolled up
    into `billing.message_usage` per tenant, campus and month (see
    §3.3).
-   **Sensitive content:** SMS and WhatsApp bodies carry minimal
    personal data (child's first name and a short message) and point to
    the app or a short authenticated link for details. Never include
    grades, medical details or balances in SMS. The exact policy is
    configurable per school, conservative by default.

### 3.3 Messaging costs: included in the subscription

**Decision (PRD §4.16):** the school's Nurtura subscription covers
messaging costs on every supported channel:

-   SMS
-   WhatsApp
-   email
-   push
-   in-app
-   sign-in and recovery codes

Schools and parents are never billed per message.

Because Nurtura carries the cost, the architecture protects against
excessive spend without breaking communication:

| Control | Design |
|---|---|
| **Cheapest effective channel first** | Default channel strategy for non-urgent messages: in-app → push → WhatsApp → SMS, using SMS for parents without the app or WhatsApp. Emergency and absence alerts use every configured channel. |
| **Fair-use allowance per plan** | Each plan includes a messaging allowance in SMS-equivalent units, scaled by enrolled students per term. Exact figures are set with the final prices, informed by spike S7 costs. Usage is shown to the school. |
| **Soft limits, never silent blocking** | At 80% of the allowance, the school and the Nurtura account manager are alerted. Above 100%, non-critical messages fall back to free channels (in-app, push, email), while **critical messages are never blocked**: emergency notices, absence alerts, OTPs, safeguarding. Repeated overuse leads to a plan-tier conversation, not a surprise bill. |
| **Abuse prevention** | Broadcast permissions; optional approval for school-wide broadcasts; per-tenant send-rate caps; duplicate-content suppression within 24 hours; length checks (multi-segment SMS warning); OTP caps and SMS-pumping controls ([05](05-identity-and-access.md) §4.5) |
| **Monitoring** | Platform dashboards for cost per tenant, per channel and per message type; anomaly alerts (a tenant at 3× its normal daily volume); monthly cost review against plan revenue |
| **Plan tiers (recommendation)** | Tiers differ by messaging allowance and premium features. All tiers include critical messaging. Tiers are configuration in `billing.subscription_plan`, not code. |

### 3.4 Provider adapters

```ts
interface SmsProvider {
  send(msg: { to: E164; body: string; idempotencyKey: string; senderId: string }): Promise<ProviderAccept>;
  parseWebhook(req: RawRequest): ProviderStatusEvent[];   // verifies signature
}
// Likewise: EmailProvider, WhatsAppProvider, PushProvider
```

-   **At least two SMS providers** are configured with health-based
    routing: failover when error rates or latency cross thresholds.
    Nigerian delivery depends heavily on route quality and on sender ID
    registration with networks.
-   **Candidates to evaluate in Phase 0:**
    -   SMS: Termii, Africa's Talking, Twilio, a direct aggregator.
    -   Email: Amazon SES, Postmark.
    -   WhatsApp: Meta Cloud API directly, or a Business Solution
        Provider.
    -   Push: Expo Push Service over FCM and APNs.

    No vendor is chosen yet: open decision OD-05.
-   **Circuit breakers** per provider. An open circuit triggers
    fallback and a console alert. Core workflows never wait on
    providers (doc 01, rule 1).

## 4. Other integrations

| Integration | Phase | Design |
|---|---|---|
| Google sign-in (OIDC) | P0 | `openid-client`; discovery cached. Google's availability affects only Google sign-in; other methods continue. |
| Object storage | P0 | S3 API, so any S3-compatible store works. Private buckets, SSE-KMS encryption, lifecycle rules by retention class. |
| Malware scanning | P0 | ClamAV container fed by S3 event → `files.scan` job. Infected files are quarantined and the uploader notified. |
| PDF rendering | P0 | Headless Chromium in an isolated worker pool rendering server-side HTML templates. Output stored and immutable per revision. |
| Payment provider | P1 | **Subscription only**, never school fees. Adapter (for example Paystack or Flutterwave, to be evaluated). Webhook confirmation is final only after server-side verification with the provider API. |
| AI model provider | P2 | Isolated `Assistant` adapter. Requests go through the tool layer, so the model receives only data returned by authorised tools. No school data used for training (contractual). Kill switch via the capability gate. Per-tenant token budgets. Prompt-injection defences: retrieved content is marked as data; tools are allowlisted; consequential actions need human confirmation. |
| Geo reference data | P2 | Nigerian states and LGAs as platform reference tables. Radius targeting uses campus coordinates. PostGIS only if radius queries become complex. |
| Accounting export | Later | CSV / standard formats generated from the journal |
| Bank statement import | Later | Upload a bank CSV; match suggestions for the bursar; confirmation still manual |

## 5. Offline and low-connectivity behaviour (mobile)

-   **Drafts** of attendance registers and assignments are stored
    locally (`expo-sqlite`) with an explicit **"Not yet sent"** state.
    The UI never claims an offline action reached the school system
    (PRD §5.5).
-   The sync queue replays requests with their original
    `Idempotency-Key` and `clientRecordedAt`. The server records both
    the client time and the server receive time.
-   **Conflicts:** if the register was submitted or changed on the
    server in the meantime (`412` on `If-Match`), the app shows both
    versions and asks the teacher to resolve. It never silently
    overwrites.
-   Whether full offline attendance is required is open decision OD-06.
    The design supports it without schema change.
