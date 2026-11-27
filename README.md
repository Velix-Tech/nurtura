# Nurtura

School operating system for Nigerian schools. Product requirements: [THE_GOD_BLUEPRINT_PRD.md](THE_GOD_BLUEPRINT_PRD.md). Technical blueprint: [docs/blueprint](docs/blueprint/README.md).

## Current state

| Part | Status |
|---|---|
| `apps/school-web` | **Front end in progress.** React + Vite + TanStack Router/Query + Tailwind. Runs entirely on an in-memory demo backend (BrightPath Schools, synthetic data). |
| `apps/api` | Back end **paused** by product-owner decision. Partial M1 code only: not wired up, not type-checked, not runnable yet. |
| `packages/capabilities` | Capability registry (Functional / Simulated / Planned) shared by front end and back end. |
| `packages/contracts` | Shared request/response schemas (M1 subset). |

## Run the front end

Requirements: Node 24, pnpm 12.

```bash
pnpm install
pnpm --filter @nurtura/capabilities build
pnpm dev:web            # http://localhost:5173
```

Pick a role on the sign-in screen, or open a role directly:
`/overview?as=proprietor`, `/overview?as=principal`, `/my-class?as=teacher` (nursery class teacher, also teaches Phonics in Nursery 1B), `/my-class?as=subject-teacher` (Mathematics in JSS 1–3 and SSS 1A), `/my-class?as=primary-teacher` (one teacher, all subjects, for Primary 1A and 2A), `/fees?as=bursar`, `/children?as=parent`, `/me?as=adult-student` (SSS 3 student aged 18+ with an activated account). Messaging (M11): `/messages?as=parent` (subject teachers, meeting requests, communication hours), `/messages?as=principal` (escalations, unassigned office messages, response overview), `/messages?as=teacher` (meeting request to answer). Admissions, timetable and lesson plans (M12): `/admissions?as=principal` (Chidera Eze is ready to enrol and links to her mother’s account), `/timetable?as=subject-teacher` (a teacher’s week), `/timetable?as=parent`, `/lesson-plans?as=principal` (review queue), `/lesson-plans?as=subject-teacher` (one plan returned for changes). Phase 2–4 (M13–M24, front end on demo data): `/development` (observations, awards, portfolio consent), `/boarding?as=proprietor` (roll calls, exeats, missing-student alerts), `/exams/sit-002?as=subject-teacher` (live CBT console; open a candidate’s “Screen”), `/transfers`, `/account` (passkeys), `/subscription?as=proprietor` (pay, auto-renew, unpaid timeline), `/opportunities`, `/analytics`, `/assistant`, `/library`, `/transport`, `/campuses`, `/accounting?as=bursar` (load a sample statement, then Match), `/improvement`. Student activation page: `/activate` (use a code shown under Student accounts).

"Reset demo" in the yellow banner restores the seed data. Nothing is saved to a server or sent to real people.

## Checks

```bash
pnpm --filter @nurtura/school-web typecheck
pnpm --filter @nurtura/school-web test
pnpm --filter @nurtura/school-web build
```

## How the front end connects to the back end later

Every screen reads and writes through the `NurturaApi` interface in `apps/school-web/src/data/api.ts`. Today it is implemented by `DemoApi` (in memory). When the back end milestones land, an HTTP implementation of the same interface replaces it, and the types move into `@nurtura/contracts`. Screens do not change.

UI permission checks (`src/domain/access.ts`) only decide what to show. The back end will enforce permissions authoritatively.
