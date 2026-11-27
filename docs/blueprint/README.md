# Nurtura Technical Blueprint

**Status:** Revision 3, final development blueprint, incorporating the
product owner's finalisation decisions. Development begins with the
Phase 0 critical spikes, then milestone M1, on the product owner's
go-ahead on the development plan ([12](12-implementation-roadmap.md)).
This is a living engineering reference: it is updated as
implementation proceeds.\
**Date:** 25 November 2026\
**What changed:** [CHANGELOG.md](CHANGELOG.md)\
**Product source of truth:** [THE_GOD_BLUEPRINT_PRD.md](../../THE_GOD_BLUEPRINT_PRD.md)
(PRD Draft 2.0, including the decisions in PRD §14.1)\
**Agent instructions:** [AI_AGENT_BUILD_PROMPT.md](../../AI_AGENT_BUILD_PROMPT.md)

This blueprint turns the PRD into a technical design for the complete
Nurtura vision (P0, P1, P2 and Later). Everything is designed now and
built in phases. Where the blueprint and the PRD disagree, the PRD
wins, and the disagreement is a defect to fix in one of them.

## Documents

| # | Deliverable | Document |
|---|---|---|
| 1 | Updated and consolidated PRD | [PRD](../../THE_GOD_BLUEPRINT_PRD.md) |
| 2 | System architecture and diagrams | [01-system-architecture.md](01-system-architecture.md) |
| 3 | Backend modules and dependency map | [02-backend-modules.md](02-backend-modules.md) |
| 4 | Database design, ERD and schema | [03-database-design.md](03-database-design.md) |
| 5 | Multi-tenant and multi-campus data architecture | [04-tenancy-and-campus.md](04-tenancy-and-campus.md) |
| 6 | Authentication, authorisation, permission matrix | [05-identity-and-access.md](05-identity-and-access.md) |
| 7 | API architecture and endpoints | [06-api-architecture.md](06-api-architecture.md) |
| 8 | Notifications, jobs and integrations | [07-async-and-integrations.md](07-async-and-integrations.md) |
| 9 | Security, privacy, audit and safeguarding | [08-security-privacy-safeguarding.md](08-security-privacy-safeguarding.md) |
| 10 | Repository and monorepo structure | [09-repository-structure.md](09-repository-structure.md) |
| 11 | Testing strategy | [10-testing-strategy.md](10-testing-strategy.md) |
| 12 | Infrastructure, deployment and CI/CD | [11-infrastructure-and-delivery.md](11-infrastructure-and-delivery.md) |
| 13 | Implementation roadmap | [12-implementation-roadmap.md](12-implementation-roadmap.md) |
| 14 | Risk register and open decisions | [13-risks-and-open-decisions.md](13-risks-and-open-decisions.md) |
| — | Examination architecture (CBT, mocks, ExamPrep) | [14-examination-architecture.md](14-examination-architecture.md) |
| — | Technical validation spikes | [15-technical-spikes.md](15-technical-spikes.md) |
| — | Change log | [CHANGELOG.md](CHANGELOG.md) |

## Planning assumptions (proposed capacity targets)

> **These are planning assumptions and proposed capacity targets, not
> validated market requirements or existing customer numbers.** They
> size the design and the load tests. They are validated by the method
> in [10](10-testing-strategy.md) §6, and they never on their own
> justify adding distributed infrastructure
> ([11](11-infrastructure-and-delivery.md) §8).
>
> Current expected requirements, proposed future targets, verified
> benchmarks and actual production usage are tracked separately in
> [13](13-risks-and-open-decisions.md) §4.

| Dimension | Planning assumption | Notes |
|---|---|---|
| Schools (tenants) | 5,000+ | Mostly 1 campus, some 2–10 |
| Students | 1,000,000 | 100–3,000 per school |
| Guardians | 1,500,000 | Many without app accounts (SMS only) |
| Staff | 100,000 | |
| Attendance rows | ~200–400M per year | Daily register plus boarding roll calls |
| Notification deliveries | Tens of millions per term | Bursts on resumption and results days |
| Countries | 1 now, more later | Currency, locale, exam boards and data region per tenant |

Our expectation, to be confirmed by measurement, is that this load
needs only a single, well-run PostgreSQL primary with replicas, as long
as high-volume tables are partitioned and queries are designed for it.
Splitting into regional "cells" is planned for multi-country data
residency, not for raw load, and only when a measured trigger requires
it.

## Key decisions at a glance

Each decision is explained in full (recommendation, reasons,
alternatives considered, trade-offs) in the document named.

| ID | Decision | Doc |
|---|---|---|
| TD-01 | Modular monolith: one deployable API and one worker process from the same codebase | 01, 02 |
| TD-02 | TypeScript end to end; Node.js 24 LTS; NestJS 11 on the Fastify adapter | 01 |
| TD-03 | PostgreSQL (17+, 18 preferred) as the single system of record; one Postgres schema per module group | 03 |
| TD-04 | Shared database and schema, `tenant_id` on every tenant row, Row-Level Security that fails closed | 04 |
| TD-05 | Own `id` (UUIDv7) on every table; composite `(tenant_id, …)` foreign keys; `campus_id` only on campus-scoped tables | 03, 04 |
| TD-06 | Drizzle ORM for typed queries; reviewed SQL migrations for RLS, triggers and grants | 03 |
| TD-07 | Own Identity module on vetted primitives, not a hosted auth SaaS; opaque server-side sessions, not JWTs | 05 |
| TD-08 | Platform staff live in a separate identity realm (company SSO), never in the school user table | 05, 08 |
| TD-09 | Authorisation: permission catalogue in code, roles as data, scoped role assignments, relationship-based access for teachers and parents | 05 |
| TD-10 | REST + OpenAPI 3.1, contract-first with Zod (ts-rest); school ID in the path, campus as a filter | 06 |
| TD-11 | Postgres-backed job queue (Graphile Worker) with a transactional outbox; no message broker | 07 |
| TD-12 | Notification pipeline with per-channel delivery records, priority lanes and provider adapters | 07 |
| TD-13 | Fee ledger: append-only double-entry journal; immutability enforced by database grants and triggers | 03 |
| TD-14 | One capability gate drives demo labels, feature flags, plan entitlements and subscription restrictions | 02 |
| TD-15 | AWS (containers on ECS Fargate, RDS, S3), kept portable; Terraform/OpenTofu; GitHub Actions | 11 |
| TD-16 | pnpm workspaces and Turborepo monorepo; module boundaries enforced by lint rules | 09 |
| TD-17 | Valkey (Redis-compatible) only for rate limiting and session caching, never as a source of truth | 01, 05 |
| TD-18 | Sensitive student fields encrypted at field level (envelope encryption via KMS) | 08 |
| TD-19 | Age gate on every authentication; no student account exists before 18; school management activates adult-student accounts (individually or in bulk) via one-time codes; the student sets their own credentials | 05 |
| TD-20 | Examinations: server-authoritative timing, invigilator-started attempts on enrolled devices, separate review window, terminal closure | 14 |

## How to review

1.  Read this page and [12-implementation-roadmap.md](12-implementation-roadmap.md)
    for the overall shape.
2.  Read [CHANGELOG.md](CHANGELOG.md) for what changed in this
    revision, and [13-risks-and-open-decisions.md](13-risks-and-open-decisions.md)
    for the open decisions.
3.  Product-sensitive areas worth your direct attention:
    -   adult-student activation at 18 ([05](05-identity-and-access.md) §3.5)
    -   examination timing and review windows ([14](14-examination-architecture.md))
    -   permission matrix ([05](05-identity-and-access.md) §7)
    -   safeguarding rules ([08](08-security-privacy-safeguarding.md))
    -   subscription data handling ([03](03-database-design.md) §9)
4.  Approve, or list the changes you want. Approval turns this
    blueprint into the technical source of truth that the build agent
    must follow.

## Conventions used in these documents

-   **Must / must not:** a binding rule once the blueprint is approved.
-   **Recommend:** the chosen design, which can be changed through a
    recorded decision.
-   **Phase tags** (P0, P1, P2, Later) follow PRD §11.
-   The product is spelled **Nurtura** everywhere, including code
    identifiers (`nurtura`).
