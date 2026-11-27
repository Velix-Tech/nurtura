# 11 — Infrastructure, Deployment and CI/CD

Domain names in this blueprint (`nurtura.app`) are placeholders until
the name is cleared (PRD §14.3).

## 1. TD-15: Cloud platform

**Recommend:** AWS, using managed services, while keeping every
component portable:

-   ECS Fargate (containers)
-   RDS for PostgreSQL (Multi-AZ)
-   ElastiCache for Valkey
-   S3, CloudFront + WAF
-   KMS, Secrets Manager
-   SES (email; one of the evaluated providers)
-   AWS Backup

Infrastructure is defined in Terraform (OpenTofu-compatible). CI/CD
runs on GitHub Actions.

**Why AWS:**

-   It has the broadest managed coverage for our needs (Object Lock,
    KMS, Backup vault lock, Fargate, RDS PITR).
-   It has an African region (Cape Town, `af-south-1`).
-   Wide hiring familiarity.

**Portability:** containers, PostgreSQL, the S3 API and OpenTelemetry
mean a future move (to another cloud, or a Nigerian data centre for
residency) changes infrastructure code, not application code.

**Alternatives considered:**

| Option | Why not chosen |
|---|---|
| GCP or Azure | Both viable, with African regions. AWS chosen for service fit and team familiarity, not because they would fail. |
| PaaS (Render, Fly.io, Railway) | Fast start, but weaker controls for compliance (VPC isolation, KMS, Object Lock, backup vaults) for children's data |
| Kubernetes (EKS) | Operational overhead without need. The PRD explicitly avoids it. Fargate gives containers without managing clusters. |
| Nigerian colocation | Best residency story, but limited managed services. Revisit through cells if regulation or customers demand it (OD-08). |

**Region:** open decision OD-08. During Phase 0, measure latency from
major Nigerian networks (MTN, Airtel, Glo, 9mobile, fixed broadband in
Lagos and Abuja) to `af-south-1` and to the nearest EU regions, and
weigh it against data residency expectations. The design works in
either.

## 2. Environments

| Environment | Purpose | Data | Providers |
|---|---|---|---|
| Local | Development | Seeds only | Docker Compose: Postgres, Valkey, MinIO (S3), Mailpit, provider **simulators** (SMS, WhatsApp, push) that can be told to succeed, delay or fail |
| Preview (per PR, web apps only) | UI review | Points at dev API | — |
| Dev | Integration of `main` | Synthetic | Sandbox or simulated |
| Staging | Production-like rehearsal: migrations, load tests, pen tests | Synthetic + de-identified snapshot | Provider sandboxes |
| **Demo** | Sales demonstrations (PRD §10.3) | Demo tenants only, resettable | **Simulators only**: can never message a real person |
| Production | Schools | Real | Live providers |

**Why the demo environment is separate from production:**

-   No chance of demo resets or simulators touching real data.
-   It runs the **same release artefacts** as production, so
    "Functional" really means production code.
-   Trade-off: one more environment to pay for. It is small.

## 3. Production topology

-   **VPC across three Availability Zones.** Public subnets hold only
    the ALB and NAT. Application, database and cache are in private
    subnets.
-   **ECS services:**
    -   `api`: at least 2 tasks per AZ, CPU and request-count
        autoscaling.
    -   `worker-critical`, `worker-high`, `worker-normal`,
        `worker-bulk`, `worker-maintenance`: separate services matching
        the job lanes ([07](07-async-and-integrations.md)), each with
        its own autoscaling on queue depth.
    -   `pdf-renderer` and `clamav`: isolated services.
-   **RDS PostgreSQL:**
    -   Multi-AZ primary, plus one read replica for reporting.
    -   Performance Insights.
    -   RDS Proxy for connection pooling.
    -   Parameters: `statement_timeout` per role,
        `idle_in_transaction_session_timeout`.
-   **ElastiCache Valkey:** a small cluster with a replica.
-   **S3:**
    -   `nurtura-prod-data`: private, SSE-KMS, versioning, lifecycle
        by retention class.
    -   `nurtura-prod-web`: static apps.
    -   `nurtura-audit-archive`: Object Lock compliance mode, in a
        separate security account.
-   **CloudFront + WAF** in front of the web apps and API. A separate
    file-download domain (no cookies) serves signed URLs.
-   **AWS accounts** (Organizations): `prod`, `staging`, `dev`,
    `demo`, `security` (logs, audit archive), `backup` (vault-locked
    copies).

## 4. CI/CD pipeline

```mermaid
flowchart LR
  PR[Pull request] --> L[Lint, typecheck, boundaries]
  L --> U[Unit + property]
  U --> I[Integration + isolation suites<br/>Testcontainers]
  I --> C[Contract / OpenAPI diff]
  C --> S[SAST, secrets, deps, IaC scan]
  S --> E[E2E smoke Playwright]
  E --> M[Merge to main]
  M --> B[Build images once<br/>SBOM + provenance, sign]
  B --> D1[Deploy dev]
  D1 --> ST[Deploy staging<br/>migration rehearsal on snapshot<br/>full E2E, ZAP, k6 weekly]
  ST --> AP{Release approval}
  AP --> MIG[Run migrations job<br/>expand phase]
  MIG --> CAN[Canary: 10% api tasks]
  CAN --> FULL[Full rollout]
  FULL --> DEMO[Deploy same release to demo]
```

**Rules:**

-   **Build once, promote the same image digest** through environments.
-   **Migrations** run as a one-off ECS task with `nurtura_owner`
    before the code rollout. They must be backward compatible (expand
    and contract, [03](03-database-design.md) §13).
-   **Canary with automatic rollback** on error rate or latency
    regressions. Rollback is a redeploy of the previous digest. The
    database is never rolled back, which is why migrations are
    backward compatible.
-   **Release windows:** avoid deploying during school-morning peaks
    (07:00–09:00 WAT) and during results-publication weeks. A deploy
    freeze calendar per term.
-   **Feature exposure** is controlled by the capability gate, so code
    ships dark and is enabled per tenant (pilot schools first).

**Web and mobile:**

-   Web apps are built per release and uploaded to S3 with immutable,
    hashed assets. `index.html` has a short cache.
-   Mobile:
    -   EAS Build for store releases.
    -   **EAS Update** for over-the-air JavaScript fixes within the
        same native runtime version, within app store rules.
    -   The minimum supported version is enforced by the API
        (`426 Upgrade Required`).
-   Marketing site deploys independently.

## 5. Observability and operations

| Concern | Recommendation |
|---|---|
| Telemetry | OpenTelemetry SDK in the API and workers → OTel Collector → a managed backend (Grafana Cloud or AWS-native; open decision OD-10). Traces carry request ID, tenant ID and module. |
| Errors | Sentry for API, web and mobile, with PII scrubbing and the request ID attached |
| Logs | Structured JSON; redaction at the logger level for known PII fields; retention 30 days hot, 1 year archive (security account) |
| SLOs (proposed) | Core API availability 99.9% monthly; attendance submit success ≥ 99.5% within 2 s during 06:30–09:30 WAT; notification planning lag p95 < 60 s; OTP delivery p95 < 30 s (SMS) |
| Alerts | SLO burn rates; queue depth or age per lane; dead letters; provider circuit open; reconciliation mismatch (pages immediately); RLS-denied writes; authentication anomaly spikes; break-glass use; backup failure |
| Status | Public status page; tenant-visible incident notices in the app |
| Runbooks | Restore, provider failover, region incident, credential compromise, data-subject request, under-18 account discovery, ledger mismatch |

## 6. Backup, recovery and continuity

Proposed targets, to be validated with pilot schools:

| Scenario | Mechanism | RPO | RTO |
|---|---|---|---|
| Bad deploy | Roll back to the previous image digest | 0 | < 15 minutes |
| Bad data change (bug, operator error) | PITR restore to a side instance, then targeted repair job | ≤ 5 minutes | Hours (scoped repair) |
| AZ failure | Multi-AZ automatic failover | ~0 | Minutes |
| Region failure | Restore from cross-region snapshot and S3 replication into a standby region (pilot light, Terraform) | ≤ 1 hour | ≤ 24 hours initially; tighten later if needed |
| Account compromise | Vault-locked backups in the separate `backup` account | ≤ 24 hours | ≤ 48 hours |

**Retention:** RDS PITR for 35 days; daily snapshots copied to the
backup account for 1 year (retention classes per OD-11).

**Restore drills** are run quarterly ([10](10-testing-strategy.md)).

## 7. Cost posture

-   Start small (right-sized RDS instance class and minimal Fargate
    tasks) and scale on metrics. No reserved capacity until usage is
    measured after the pilot.
-   The largest variable cost is likely **SMS and WhatsApp**, not
    infrastructure. **Nurtura carries this cost** because messaging is
    included in the school subscription (PRD §4.16), so it is
    controlled through cheapest-channel-first routing, fair-use
    allowances and monitoring ([07](07-async-and-integrations.md)
    §3.3). Plan prices must be set from the measured cost per school
    (spike S9).
-   Monthly cost review per environment, with tags per module and
    environment.

## 8. Capacity planning

The capacity targets in the [README](README.md) are **planning
assumptions, not validated market requirements or customer numbers.**
They size the design and the tests. They do not justify extra
infrastructure.

**Rule: keep the simplest architecture that meets the validated load.**
Each scaling step below happens only when measurements cross its
trigger, never in anticipation:

| Step | Trigger (sustained, measured) | Action |
|---|---|---|
| 0 (start) | — | One Multi-AZ primary, one read replica, minimal Fargate tasks |
| 1 | API p95 above SLO, or task CPU > 60% at peak | More API tasks (horizontal); no architecture change |
| 2 | Primary CPU > 60% at peak, or replica lag affecting reports | Larger instance class; move more read paths to the replica |
| 3 | Queue lag above SLO in the notification lane | More worker tasks; provider batching; then (spike S5 fallback) SQS for fan-out only |
| 4 | Single-table size or vacuum time hurting (attendance, deliveries, audit) | Already partitioned: archive old partitions to cheaper storage |
| 5 | Primary at the largest sensible instance, or a data-residency requirement | Regional cells (doc 04 §8). Not before. |

Validation method: [10](10-testing-strategy.md) §6.
