# 10 — Testing Strategy

## 1. Principles

-   **Test business rules where they live.** Rich domain logic (ledger,
    grading, identity linking, subscription state, consent, attendance
    corrections) gets dense unit and property tests. Thin CRUD gets
    integration tests instead of mock-heavy unit tests.
-   **Real PostgreSQL for anything touching data.** Use Testcontainers,
    with the same major version as production, RLS enabled and the
    application connecting as `nurtura_app`. Never mock the database to
    test queries, RLS or constraints.
-   **Security properties are tests, not reviews.** Tenant isolation,
    campus scope, the permission matrix, "no access under 18",
    examination closure and ledger immutability are asserted
    automatically on every pull request.
-   **The demo scenarios are the end-to-end acceptance suite** (PRD §9,
    build prompt §6).

## 2. Test layers

| Layer | Tool | Scope | Runs |
|---|---|---|---|
| Unit | Vitest | Domain rules, pure functions, `domain-shared` | Every PR (seconds) |
| Property-based | fast-check (with Vitest) | Ledger (random sequences of invoice, discount, payment, reversal and allocation always keep entries balanced, balances equal to the journal sum, allocations ≤ payment); grading (weights, bands, rounding); fee allocation order | Every PR |
| Integration | Vitest + Testcontainers PostgreSQL | Use case → repository → database, including constraints, triggers, RLS and outbox writes | Every PR |
| Contract | ts-rest/Zod + OpenAPI diff | Breaking-change detection against `main`'s OpenAPI; response-schema validation in integration tests | Every PR |
| API (HTTP) | Vitest + `fastify.inject` / supertest | Auth flows, permissions, problem+json errors, idempotency, `If-Match` | Every PR |
| Isolation and security suites | Generated tests (see §3) | Cross-tenant, cross-campus, permission matrix, no-student-auth | Every PR |
| End-to-end web | Playwright | Demo scenarios A–K, critical role journeys, cross-browser (Chromium, WebKit) | PR (smoke), nightly (full) |
| End-to-end mobile | Maestro | Teacher attendance (including offline → sync), parent assignment acknowledgement, payment evidence upload | Nightly + release |
| Accessibility | axe (Playwright) + manual screen-reader passes | Major workflows; WCAG 2.2 AA target | PR (axe), release (manual) |
| Performance | k6 | Morning attendance peak, results-day parent spike, bulk broadcast planning, invoice runs | Weekly on staging + before releases |
| Security (dynamic) | OWASP ZAP baseline on staging; external penetration test | Web, API | Weekly (ZAP); pre-pilot and yearly (pen test) |
| Static and supply-chain | Semgrep/CodeQL, gitleaks, OSV/npm audit, Trivy, Checkov | Code, secrets, dependencies, images, IaC | Every PR |
| Migration | Apply all migrations to an empty DB and to a production-like snapshot; run against the previous app version | Expand/contract safety | Every PR touching `db/` |
| Restore drill | Restore production backup into an isolated account; run reconciliation | Backup validity, RPO/RTO | Quarterly |

## 3. Generated security suites

1.  **RLS coverage:** introspect `pg_class` and `pg_policies`. Every
    table with `tenant_id` must have RLS enabled, plus the
    standard policy. A new table without it fails CI.
2.  **Cross-tenant API suite:**
    -   Seed tenants A and B with the same shape of data.
    -   For every route in the contract registry, call it as a fully
        privileged user of A with B's IDs: expect **404**.
    -   List endpoints must never return B's IDs.
    -   New routes are included automatically because the suite
        iterates the contract registry.
3.  **Cross-campus suite:** same approach with campus-scoped principals.
4.  **Permission matrix suite:**
    -   For every (role, permission) pair in the default matrix
        ([05](05-identity-and-access.md) §7), assert allow or deny on a
        representative endpoint.
    -   The test is generated from `packages/permissions`, so the
        matrix document, code and tests cannot drift. A doc generator
        produces the matrix table from the same source.
5.  **Relationship tests:**
    -   A teacher without an assignment for a class is denied.
    -   A parent without a link is denied.
    -   A parent link with `can_view_fees = false` hides fees.
6.  **Under-18 access test:**
    -   Asserts that no route under `/auth`, and no token issuer, can
        produce a session for anyone under 18.
    -   Asserts that no `student_account` can be created for a student
        under 18, and that a pending account never has a `user_id`.
    -   Asserts that no endpoint links a guardian from a Student ID.
    -   See §5 for the full age-gate suite.
7.  **Ledger immutability:** attempting UPDATE or DELETE as
    `nurtura_app` on append-only tables fails. Unbalanced entries fail
    at commit.
8.  **Capability gate:** restricted subscriptions never block protected
    capabilities (attendance, roll calls, emergency notices, record
    viewing, export).

## 4. Test data

-   **Factories per module** (`test/factories`) build valid aggregates
    with sensible defaults. There are no shared mutable fixtures.
-   **The demo seed is a tested artefact.** A consistency check runs
    after seeding:
    -   counts match
    -   charts' source data sums correctly
    -   mock exam scores are consistent with answers
    -   balances equal journal sums

    This meets the PRD requirement that demo data must not contradict
    itself.
-   **No real personal data in any non-production environment.**
    Production snapshots used for migration testing are de-identified
    by a dedicated job before leaving the production account.

## 5. Age gate and examination test suites

-   **Age gate:**
    -   No route can create a session for anyone under 18. Covers
        activation initiation, reveal and redemption below 18 (individual
        and bulk), and a DOB corrected after activation, which must
        revoke sessions at the next request.
    -   Bulk activation never returns or lists codes together; a
        revealed code cannot be revealed again.
    -   Property tests on age computation (tenant timezone, 29 February
        birthdays, the exact minute of the 18th birthday).
    -   Parent access and notifications are unchanged after activation.
-   **Guardian communication lifecycle:** when a guardian's last child
    leaves, general messages stop and only `post_enrolment_allowed`
    templates about that child are delivered ([07](07-async-and-integrations.md) §3.2).
-   **Examinations:** the timing, access and closure tests listed in
    [14](14-examination-architecture.md) §9. Every `/v1/cbt` endpoint
    must return 403 after closure, and the suite iterates them
    automatically.

## 6. Capacity validation against the planning targets

The README targets (5,000 schools, about 1M students, about 1.5M
guardians, 100,000 staff, about 200–400M attendance rows a year, tens
of millions of notification deliveries per term) are **planning
assumptions, not validated requirements**. We validate the
architecture against them in four steps:

1.  **Synthetic data at target scale.**
    -   A generator builds 5,000 tenants with realistic shapes (size
        distribution, multi-campus share, guardians per student, one
        year of attendance, two terms of fees and results), on a
        staging database sized like production.
    -   The generated data passes the same consistency checks as the
        demo seed.
2.  **Workload model and load tests (k6).** Scenarios from real school
    rhythms:
    -   the morning register peak (06:30–09:30 WAT)
    -   the results-publication parent spike
    -   the resumption broadcast to all guardians
    -   a term-start invoice run
    -   a 500-candidate CBT sitting

    Each runs at 1×, 2× and 3× the modelled peak.
3.  **Database profiling.**
    -   `pg_stat_statements` and `auto_explain` on staging during the
        load tests.
    -   `EXPLAIN (ANALYZE, BUFFERS)` reviews of the 30 most frequent and
        30 slowest queries, with partition pruning confirmed and index
        use checked.
    -   Lock waits and RLS overhead (spike S3).
    -   Connection-pool sizing.
4.  **Capacity and cost model.**
    -   From measured throughput per API task, worker task and database
        CPU, derive the infrastructure needed at 25%, 50% and 100% of
        targets, with 40% headroom, and the cost per school (with S7
        messaging costs).
    -   The model is recorded as an ADR and re-run each quarter and
        before each phase.

**When it runs:**

-   10% scale in Phase 0 (spikes).
-   100% scale on staging before the pilot.
-   Re-run quarterly and before major launches.

**Outcomes:** results set the scaling triggers in
[11](11-infrastructure-and-delivery.md) §8. **No distributed component
is added unless a measured trigger requires it.**

## 7. Quality gates

| Gate | Requirement |
|---|---|
| Merge to `main` | All PR-level suites green; coverage ≥ 90% lines on `domain/` folders of finance, grading, identity-access and billing (no global coverage target); no new high or critical vulnerabilities; OpenAPI diff reviewed |
| Release to production | Nightly E2E green; k6 within budgets (p95 read < 500 ms, write < 800 ms at target load, per PRD §5.4); migration rehearsal on a production-like snapshot passed |
| Pilot readiness | External penetration test with no open high or critical findings; restore drill passed; DPIA done; accessibility manual pass |
