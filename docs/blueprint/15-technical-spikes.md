# 15 — Technical Validation Spikes (Phase 0)

Before full implementation we validate the riskiest decisions with
small, time-boxed spikes.

**Rules for every spike:**

-   **Throwaway code.** Spike code is a prototype and is not merged
    into the product.
-   **The output is a decision record (ADR)**, with measurements
    attached.
-   **Adoption only on meeting the criteria.** A spike that misses its
    adoption criteria triggers the stated fallback, not wishful
    adoption.

**Measurements use the planning capacity targets** (README "Planning
assumptions"), which are **not validated market numbers**. Spikes run
at 10% of target scale unless stated; the full-scale run happens before
the pilot ([10](10-testing-strategy.md) §6).

| # | Spike | What we must prove | How we test it | Adopt if | Fallback |
|---|---|---|---|---|---|
| S1 | **Authentication and account lifecycle** | Our own identity module can implement the three sign-in methods, the linking rules, sessions, MFA, recovery and adult-student activation (individual and bulk) safely and simply | Prototype the flows; abuse-case tests (enumeration, credential stuffing, refresh-token reuse, Google auto-link with an unverified email, SIM-swap recovery for privileged users); a short external security review of the design | All abuse cases blocked; flows in fewer than about 2,000 lines of auth code over vetted libraries; reviewer finds no high-severity design flaw | Adopt a library foundation (for example Better Auth) under our linking rules, or a hosted provider for the email/Google parts only |
| S2 | **Age verification and access restriction** | No account can be created for, or redeemed by, anyone under 18, even with a valid activation code; age is computed correctly across timezones and leap days; a DOB correction revokes access immediately; under-18 attempts are audited | Property tests on age computation (tenant timezone, 29 February birthdays); tests generating codes and attempting claims around the 18th birthday at minute precision; DOB-change revocation test | Zero false grants in property runs; revocation takes effect at the next request (no cached grant beyond 60 seconds) | Tighten: no grant without a school-attested verification step, plus manual approval queue |
| S3 | **Multi-tenant isolation and RLS** | RLS with `set_config` per transaction works through RDS Proxy or PgBouncer in transaction mode, fails closed, and costs ≤ 10% latency on hot queries | Load test with mixed-tenant traffic on pooled connections; deliberately omit the context to confirm zero rows; compare `EXPLAIN ANALYZE` with and without RLS on the 20 hottest queries | No cross-tenant row in 10M randomised requests; fail-closed confirmed; overhead ≤ 10% p95 | Keep RLS but move the hottest read paths to security-barrier views; reconsider pooling mode |
| S4 | **Database schema and ORM** | Drizzle handles composite foreign keys, partitioned tables, RLS migrations and `TenantTx` typing without fighting us | Implement the people, attendance and finance schemas plus 10 representative queries and migrations (including a partitioned table and an expand/contract change) | Every case expressible without raw-SQL escape hatches beyond migrations; generated SQL is reviewable; type safety holds | Kysely (query builder) + hand-written SQL migrations |
| S5 | **Background job processing** | Graphile Worker plus the outbox sustains the burst load: a resumption notice to 1.5M guardians planned in ≤ 10 minutes without hurting API latency; per-tenant fairness works | Synthetic burst at full planning scale on staging-size RDS; measure queue lag, API p95 during the burst, database CPU | Planning lag ≤ 10 minutes; API p95 regression ≤ 20% during the burst; no starvation of other tenants | pg-boss; or SQS for the notification fan-out only, keeping the outbox |
| S6 | **File storage and secure access** | Presigned uploads, malware scanning, tenant-prefixed keys and short-lived signed downloads work on low-end Android over 3G, and no file is served before it is scanned clean | Upload and download tests from throttled networks; EICAR test file; attempt cross-tenant key access; expired-URL access | Infected files never served; cross-tenant access impossible; 5 MB photo upload succeeds on throttled 3G with resume or retry | Server-proxied uploads for small files; different scanning service |
| S7 | **Notification providers and delivery reliability** | At least two SMS providers deliver reliably across MTN, Airtel, Glo and 9mobile with trustworthy delivery reports; WhatsApp templates are approved and delivered; cost per message fits the subscription model | Send controlled test batches to consenting staff and test devices on each network; compare provider-reported against handset-confirmed delivery; measure latency and cost; test failover | ≥ 95% handset-confirmed delivery within 2 minutes per network on the primary provider; report accuracy ≥ 98%; failover works; unit costs within the plan's messaging budget | Different provider mix; push and WhatsApp first, SMS only for critical notices |
| S8 | **Examination timing and supervised controls** | Server-authoritative timing, auto-submit, review windows and closure work for a 500-candidate sitting; device binding and IP allowlisting stop home access; the kiosk client clears content on close | Simulated sitting with 500 headless clients (k6 browser or Playwright) on throttled school Wi-Fi; clock-skewed devices; token replay from another network; kiosk tests on Chromebook, Windows and Android | Deadlines enforced within 5 seconds; zero accepted late answers; zero access after close; autosave p95 ≤ 500 ms at 500 concurrent candidates | Section-by-section download with server checkpoints; require managed kiosk devices for centres |
| S9 | **Deployment architecture and operating costs** | The AWS design (Fargate, RDS, Valkey, S3) meets SLO targets at planning scale, and monthly cost per school (infrastructure plus messaging) fits the subscription pricing | Terraform the staging stack; run the capacity test ([10](10-testing-strategy.md) §6); build a cost model from measured resource use plus S7 unit costs; measure latency from Nigerian networks to candidate regions | SLOs met at planning scale with ≥ 40% headroom; cost per school per term within the agreed margin of the illustrative price | Smaller instance classes or fewer always-on tasks; alternative region; revisit plan tiers |
| S10 | **Ledger posting** | The posting service keeps invariants under concurrency; receipt numbering does not become a bottleneck | Property tests with random operation sequences; 50 concurrent confirmations per tenant | Invariants always hold; confirmation p95 ≤ 800 ms | Per-campus receipt series; queue confirmations per tenant |
| S11 | **Offline attendance** | Offline capture with idempotent replay and visible conflict resolution works on low-end Android | Field test with pilot-school teachers on their own devices | Teachers complete a register offline and sync without confusion in ≥ 90% of trials | Drafts only, with an explicit "connect to submit" step |
| S12 | **Report-card PDF rendering** | Headless Chromium renders a whole school's report cards (3,000) in under 30 minutes | Bulk render on staging | Throughput met; output identical on re-render | Dedicated PDF library for report cards |

**Order:** S3, S4 and S1/S2 first (they shape the foundation), then S5,
S6 and S10, then S7, S8 and S9 (they need provider accounts and
devices), then S11 and S12 alongside M1–M2.

**Exit:** all spike ADRs accepted by the product owner and tech lead
before M2 starts. S7, S8, S11 and S12 may finish later, but must be
done before the milestone that depends on them.
