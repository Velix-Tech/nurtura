# 09 — Repository and Monorepo Structure

## 1. TD-16: One monorepo, pnpm workspaces and Turborepo

**Recommend:** a single Git repository `nurtura`, using pnpm
workspaces and Turborepo for task orchestration and caching.

**Why:**

-   Shared contracts, validation, domain rules and design tokens change
    atomically with their consumers in one pull request.
-   One CI pipeline.
-   Turborepo only rebuilds and tests what changed.

**Alternatives considered:**

-   **Polyrepo:** contract drift and version juggling between API and
    clients.
-   **Nx:** more powerful generators and graph rules, but heavier. We
    can adopt it if Turborepo plus lint rules become insufficient.

**Trade-off:** one repository grows large. Mitigated by build caching
and CODEOWNERS.

## 2. Layout

```text
nurtura/
  apps/
    api/                       # NestJS modular monolith: builds BOTH `api` and `worker` entrypoints
      src/
        main.api.ts
        main.worker.ts
        kernel/                # tenancy tx, outbox, jobs, idempotency, errors, capability gate, imports
        modules/
          identity-access/
          tenancy/
          academic/
          people/              # Students & Guardians + Staff (two modules, one folder each inside)
          attendance/
          teaching/
          grading/
          finance/
          comms/
          notify/
          reporting/
          support/
          audit/
          files/
          billing/
          admissions/          # P1 (created when built)
          exams/               # P1
          development/         # P1
          opportunities/       # P2
      db/
        schema/                # Drizzle schema per DB schema (identity.ts, finance.ts, ...)
        migrations/            # generated + hand-written SQL (RLS, triggers, grants, partitions)
        seeds/                 # reference data + demo tenant
      test/                    # integration & isolation suites (Testcontainers)
    school-web/                # React + Vite (includes the CBT kiosk route, P1)
    mobile/                    # Expo
    platform-console/          # React + Vite (separate auth realm)
    marketing-web/             # Next.js
  packages/
    contracts/                 # Zod schemas + ts-rest routers → OpenAPI
    api-client/                # generated typed client used by web + mobile + console
    domain-shared/             # pure, dependency-free rules needed on both sides (money, grade calc, dates)
    capabilities/              # capability registry (functional/simulated/planned, phase)
    permissions/               # permission catalogue (keys, risk, allowed scopes) — used by API and UIs
    ui-web/                    # web component library (Radix + Tailwind), tokens applied
    design-tokens/             # colours, type, spacing → CSS vars + RN theme
    i18n/                      # message catalogues
    config/                    # eslint, tsconfig, prettier, vitest presets
  infra/
    terraform/                 # environments: dev, staging, prod (+ modules)
    docker/                    # Dockerfiles: api/worker, clamav, pdf-renderer
  docs/
    blueprint/                 # this blueprint
    decisions/                 # ADRs (one file per decision; TD-xx become ADR-xxxx on approval)
    runbooks/                  # incidents, restore, break-glass, provider failover
    security/                  # threat-model template, DPIA
  .github/
    workflows/                 # CI/CD
    CODEOWNERS
```

**Deliberately not separate packages:**

-   Each backend module stays a folder inside `apps/api`, not an npm
    package. Packages per module would add build and version overhead
    without benefit inside one deployable. Boundaries are enforced by
    lint rules instead (§3).
-   No `utils` grab-bag package. Shared code lives with a clear owner
    (`domain-shared`, `kernel`).

## 3. Boundary enforcement

| Rule | Tool |
|---|---|
| A module imports another module only through `modules/<x>/public` | `dependency-cruiser` rule + ESLint `no-restricted-imports` patterns |
| No circular dependencies between modules | `dependency-cruiser` |
| `domain/` code imports nothing from NestJS, Drizzle or infrastructure | `dependency-cruiser` |
| Repositories take a `TenantTx`, never a raw database handle | TypeScript types + lint |
| Frontends import only `contracts`, `api-client`, `domain-shared`, `ui-web`/tokens, `capabilities`, `permissions`, `i18n` | Workspace dependency rules |
| Permission keys used in code exist in the catalogue | Custom lint / TypeScript literal types |
| `marketing-web` has no dependency on `api-client` auth paths | Workspace rules |

## 4. Engineering conventions

-   **Branching:** trunk-based development. Short-lived branches;
    pull requests into `main`.
-   **Commits:** Conventional Commits.
-   **Feature flags:** incomplete features hide behind the capability
    gate, not long-lived branches.
-   **ADRs:** every TD-xx in this blueprint becomes an ADR on approval.
    New significant decisions need an ADR in the same pull request.
-   **CODEOWNERS:** `identity-access`, `finance`, `kernel` (tenancy,
    outbox) and `db/migrations` need two approvals, including a senior
    owner.
-   **Code style:** strict TypeScript (`strict`,
    `noUncheckedIndexedAccess`); no `any` in domain code; Prettier and
    ESLint shared presets.
-   **Environment variables:** typed and validated at startup (Zod);
    the process refuses to start on missing or invalid configuration.
