# 13 — Risk Register, Open Decisions and Legal Review Items

## 1. Risk register

Likelihood (L) and impact (I): H = high, M = medium, L = low.

| ID | Risk | L | I | Mitigation | Early warning |
|---|---|---|---|---|---|
| R01 | Tenant isolation defect exposes another school's data | M | H | RLS that fails closed; composite foreign keys; generated cross-tenant suites; `TenantTx` typing; pen test | RLS-denied writes in logs; isolation test flakiness |
| R02 | Parent gains access to a child they're not linked to | M | H | Staff-only linking; invitation to the contact on record; Student ID not a credential; relationship tests | "Wrong child" tickets; link-change audit spikes |
| R03 | Account takeover via SIM swap or weak passwords | M | H | MFA (no SMS) for privileged roles; breached-password checks; new-device alerts; session revocation | Authentication anomaly alerts |
| R04 | Fee ledger bugs produce wrong balances | M | H | Double-entry invariants; property tests; nightly reconciliation; append-only; single posting service | Reconciliation mismatch (paged) |
| R05 | Bank-detail fraud shows parents a wrong account | L | H | Step-up + dual approval; notify proprietor and finance users; audit; banner after change | Bank-account change events |
| R06 | SMS/WhatsApp deliverability worse than expected | H | M | Two SMS providers with failover; push and in-app first; spike S7 | Delivery-rate dashboards |
| R07 | Low teacher adoption | M | H | Mobile-first registers, bulk actions, offline drafts, co-design with pilots | Time-to-mark; weekly active teachers |
| R08 | Full-vision scope spreads the team thin | H | H | One Phase 1 milestone at a time; vertical slices; capability gate; phases protect scope | Milestones slipping; partially built modules |
| R09 | PostgreSQL load (queue, audit, attendance) | M | M | Partitioning; batching; replicas; capacity validation (doc 10 §6) | DB CPU and IOPS; queue age |
| R10 | Own identity implementation has a security flaw | M | H | Vetted primitives; two-reviewer CODEOWNERS; external design review (S1); pen test | Review and pen-test findings |
| R11 | Offline sync conflicts corrupt attendance | M | M | Idempotent replay; `If-Match` conflicts surfaced, never auto-merged | Conflict rate |
| R12 | Grading variation exceeds the configuration model | M | M | Pilot variants captured in Phase 0; strategy-based grading; templated report cards | Custom-request backlog |
| R13 | Legal non-compliance (NDPA, children's data, consent, retention, transfers) | M | H | Legal review items (§3) with explicit feature dependencies; DPIAs; data processing agreement | Regulator guidance changes |
| R14 | Vendor lock-in | L | M | Adapters; S3 API; PostgreSQL; OpenTelemetry; Terraform | — |
| R15 | Exam content rights | M | H | Original or licensed content; licence metadata; non-affiliation wording | Content-source audit |
| R16 | AI assistant leaks data or harms children (P2) | M | H | Tools reuse authorisation; adults only; no diagnoses; audit; kill switch; DPIA | Red-team findings |
| R17 | Organiser misuse (P2) | L | H | Verification, moderation, no contact paths, consented shares | Moderation signals |
| R18 | Key-person dependency | M | M | ADRs, runbooks, pairing on identity, finance and kernel | — |
| R19 | Data residency for new countries | L | M | `data_region`, cells, OD-07 | Market plans |
| R20 | Demo overstates readiness | L | M | Capability registry labels; production artefacts | Sales material review |
| R21 | Messaging costs exceed subscription revenue (Nurtura carries them) | M | H | Cheapest channel first; fair-use allowances; soft limits that never block critical messages; anomaly alerts; prices from measured cost (S7, S9) | Cost per school per term vs price; tenants above 80% of allowance |
| R22 | A minor gains access through student-account activation (wrong DOB) | L | H | No account before activation; eligibility and age re-checked at initiation, reveal, redemption and every request; DOB attestation; single-use codes; audit | Age-gate denials; DOB corrections after activation |
| R23 | Activation codes exposed (bulk lists, shoulder-surfing, wrong guardian) | M | M | Codes never listed together; one-time reveal with auto-hide; recent re-authentication; 24-hour in-office codes; 5-attempt lock; re-issue revokes old | Failed-redemption spikes |
| R24 | Examination integrity compromised | M | H | Server-authoritative timing; enrolled devices; IP allowlists; review only after sitting close; terminal closure; audit (doc 14) | Late-answer rejections; unexpected-IP tokens |
| R25 | School CBT infrastructure unreliable (devices, power, Wi-Fi) | H | M | Autosave; reconnection with audited extensions; device moves; S8 load test; local-network CBT later (M23) | Disconnection rate |
| R26 | Planning capacity assumptions are wrong (either way) | M | M | Treated as assumptions; staged validation; scaling only on measured triggers (doc 11 §8) | Actual vs planned growth |

## 2. Open decisions

**Closed by the product owner** (recorded in PRD §14.1, not reopened
unless a genuine technical, security or legal conflict emerges):

| Former item | Decision |
|---|---|
| Handover interpretation | School management activates adult-student accounts at 18, individually or in bulk, using one-time activation codes; no credentials before 18 |
| OD-21 | Adult students see fee status, amount payable and outstanding balance |
| OD-22 | The review window opens only after the whole sitting closes |
| OD-24 | The account lifecycle is designed in from the start; activation is built in Phase 1 (M9) |
| Messaging charges | Covered by the subscription; no separate mandatory messaging charge |

**Still open.** Each has a conservative working assumption so it does
not block unrelated work. "Blocks" names the only milestone it affects.

| ID | Question | Working assumption (reversible) | Blocks | Owner |
|---|---|---|---|---|
| OD-01 | Approve TD-01 to TD-20 | Approve | M1 start | Product owner + tech lead |
| OD-02 | Drizzle vs Kysely | Drizzle (S4) | M1 | Tech lead |
| OD-03 | Graphile Worker vs pg-boss | Graphile Worker (S5) | M1 | Tech lead |
| OD-04 | Campus-level RLS | App-layer campus scope only | Nothing | Tech lead |
| OD-05 | SMS, WhatsApp and email providers | Decide from S7 | M6 | Product + tech lead |
| OD-06 | Offline attendance scope | Full offline capture with pending state, if S11 passes; otherwise drafts | M5 | Product owner |
| OD-07 | Identity scope across regions | Single region now | Country 2 | Product + tech lead |
| OD-08 | Hosting region and data residency | Decide from S9 latency measurements and legal advice | M1 production account | Product owner + counsel |
| OD-10 | Observability backend | Grafana Cloud or AWS-native (cost-led) | M1 | Tech lead |
| OD-11 | Retention periods (including alumni guardian access, exam attempts, post-cancellation) | Conservative defaults as configuration; adjust after legal review | M10 (configuration values only) | Product owner + counsel |
| OD-12 | Second approver for large payment reversals | Per-school setting, default on above a threshold | Nothing (default works) | Product owner |
| OD-13 | Leadership oversight of conversations | Per school; default "on report or escalation"; disclosed | Nothing | Product owner |
| OD-14 | Personal data allowed in SMS | Minimal by default | Nothing | Product owner |
| OD-15 | Overdue warning channels and restricted activities | Email + in-app + logged representative call; restrict non-protected capabilities only | Nothing | Product owner |
| OD-16 | Custom roles per tenant | Phase 2 | M11 | Product owner |
| OD-17 | Report-card PDF engine | Chromium (S12) | M7 | Tech lead |
| OD-18 | Domain and trademark clearance for "Nurtura" | Placeholder domains | Public launch | Product owner |
| OD-19 | Fair-use allowances and plan tiers | Configurable allowance with alerts only; no hard caps; refine after pilot | Nothing | Product owner |
| OD-20 | Adult students messaging the school; other adult permissions | Not enabled (read-only dashboard); refine after pilot | Nothing | Product owner |
| OD-23 | CBT kiosk approach | Decide from S8 | M15 | Tech lead |
| OD-25 | Activation login identifier: Nurtura Student ID vs registration number | Accept both (school code + either), resolved server-side | Nothing | Product owner |

## 3. Legal and compliance review items

These are tracked as product and compliance review items. **They do not
block foundational engineering.** Where a feature genuinely depends on
one, the feature is built but released to schools only when the item is
cleared, using the capability gate.

| ID | Item | Feature depending on it | Effect |
|---|---|---|---|
| L1 | Adult-student accounts: parents' continued access to an 18+ student's records and notifications; guardians' consent role for an adult; adequacy of DOB attestation as age verification | M9 adult-student activation | Built in M9; released when L1 is cleared |
| L2 | Children's data: lawful bases, parental consent where consent is the basis, privacy notices, controller/processor roles and the data processing agreement | Pilot launch (all features) | Required before pilot go-live, not before building |
| L3 | 18+ declaration sufficiency for adult registration | M2 registration flow | Build proceeds; wording adjusted if needed |
| L4 | Retention periods and alumni-guardian access (OD-11) | M10 configuration values | Defaults set conservatively; values updated |
| L5 | Cross-border hosting (OD-08) | Production account region | Staging proceeds in any region |
| L6 | Photos, portfolios and opportunity consent | M13, M17 | Before those milestones |
| L7 | AI assistant DPIA | M19 | Before that milestone |

Details of the engineering observations: [08](08-security-privacy-safeguarding.md) §3.1.

## 4. Capacity: four separate categories

Kept apart so planning figures are never mistaken for facts
([README](README.md)):

| Category | Current content |
|---|---|
| **Current expected requirements** | Pilot scale: 2–3 schools (PRD §12). Exact student, staff and guardian counts are recorded at pilot onboarding. |
| **Proposed future capacity targets** (planning assumptions) | 5,000+ schools, about 1M students, about 1.5M guardians, 100,000 staff, with the derived attendance and notification volumes. Not validated. |
| **Verified performance benchmarks** | None yet. Filled by spikes (10% scale) and the pre-pilot capacity run (100% of targets), each recorded as an ADR with measurements. |
| **Actual production usage** | None yet. Reported monthly from production telemetry once the pilot starts. |

## 5. Assumptions made in this blueprint

These are reversible. Each will be confirmed with pilot evidence.

1.  Academic sessions and terms are school-wide, with campus overrides
    later.
2.  A guardian with an account can belong to several schools under one
    login.
3.  Staff without logins exist (and count for billing).
4.  Exam content is platform-curated packs plus school-authored
    questions.
5.  Nurtura's own revenue accounting happens externally. Platform
    billing records are append-only documents.
6.  English is the only launch language; i18n is ready.
7.  The school-recorded, staff-attested DOB is the age source for
    students (L1).
8.  Guardians keep read access to a departed child's final records
    until the school ends the link or retention applies (L4).
