# Change Log

## PRD Draft 2.3: class ladder and subjects

**Date:** 25 November 2026\
**Trigger:** product owner direction during front-end build

| # | What changed | Where | Why |
|---|---|---|---|
| 1 | Default class ladder is Creche → Nursery 1–3 → Primary 1–6 → JSS 1–3 → SSS 1–3 ("SSS", not "SS"); Pre-Nursery removed from the default | PRD §4.2; `apps/school-web/src/domain/curriculum.ts` | Standard used by most Nigerian private schools |
| 2 | Each level has a default subject list (Creche activities; Nursery 1 vs 2–3; lower vs upper primary; JSS; SSS core plus stream electives). Senior classes carry a stream: Science, Arts or Commercial | PRD §4.2; `curriculum.ts` | Classes must show every subject students take, with its teacher |

---

## Revision 3 / PRD Draft 2.2: finalisation for development

**Date:** 25 November 2026\
**Trigger:** the product owner's finalisation decisions (`my_answer.md`)\
**Status:** final development blueprint. Development starts with the
Phase 0 critical spikes, then M1, on the product owner's go-ahead on
the development plan. No application code has been written yet.

| # | What changed | Where | Why |
|---|---|---|---|
| 1 | Name "Nurtura" re-confirmed; consistency check clean | All | Decision 1 |
| 2 | **Student account model replaced.** Revision 2's "custodial account reserved at enrolment" is removed: **no account and no credentials exist before 18.** At 18, school management activates the account **individually** (controlled one-time reveal of one student's login ID and code in the office) or **in bulk** (one code per student, never listed, exported or printed together). Delivery: in office, via the parent, or to the student's own or school-domain email/phone. The student sets their own credentials; codes are single-use, expiring and attempt-locked. | PRD §2.2, §4.3, §4.17; blueprint 05 §3.4–3.5, 03 (`student_account`, `student_account_activation`, `…_batch`), 06 (activation endpoints), 02, 08, 10, 15; build prompt §5.1 | Decision 2. A one-time code was chosen over a temporary password: same job, but it only allows setting the student's own credentials. |
| 3 | Adult-student dashboard: own records **plus fee status, amount payable and outstanding balance**; no admin functions; messaging not enabled yet; opportunities (P2) with guardian consent retained. Parents keep notifications and consent responsibilities while the student is enrolled. | PRD §4.17, D19; blueprint 05 §3.5–§7 | Decisions 2 and 7; OD-21 closed |
| 4 | Activation moved from Phase 2 into **Phase 1 as milestone M9** | Blueprint 12; PRD §11; build prompt §10 | Decision 5 (OD-24 closed) |
| 5 | **Guardian communication lifecycle:** notification classes (`general`, `student_specific`, `account`) and a `post_enrolment_allowed` template flag. General messages only reach guardians with ≥1 actively enrolled child in the audience; specific relevant messages (results, outstanding matters, pending processes) continue after a child leaves. | Blueprint 07 §3.2, 03 (`notify.notification`, `notify.template`); PRD §4.7, D17; build prompt §5.1 | Decision 3 |
| 6 | Exam review window **always** opens after the whole sitting closes (option removed); explicit 8-step sequence; questions inaccessible as soon as a candidate's duration expires; server enforcement stated | Blueprint 14 §2; PRD §4.13, D18; build prompt §5.11 | Decision 4 (OD-22 closed) |
| 7 | Messaging included in the subscription; no separate mandatory charge; allowances and tiers refined later (OD-19 non-blocking) | PRD §4.16 (unchanged rule), 13 | Decision 6 (confirmation) |
| 8 | Legal review recorded as compliance items L1–L7 with the **only** feature each gates; L1 gates the *release* of M9, not the build | Blueprint 13 §3, 08 §3.1; PRD §4.17, D20 | Decision 8 |
| 9 | Capacity: four separate categories (current expected requirements, proposed future targets, verified benchmarks, actual usage) | Blueprint 13 §4, README; PRD §5.4, D15 | Decision 9 |
| 10 | **Roadmap rewritten as the development plan:** Phase 1 = ten sequential milestones, each with objective, scope, features and tasks, dependencies, database changes, API, frontend, security and permissions, testing, acceptance criteria, deliverables and demonstrable outcome; critical spikes per architectural choice; renumbered later milestones (Phase 2 M11–M16, Phase 3 M17–M19, Phase 4 M20–M24) | Blueprint 12; PRD §11; build prompt §10 | Decisions 10 and 11 |
| 11 | Decision register cleaned: answered items closed; every open item has a working assumption and names the only milestone it blocks; new OD-25 (activation login identifier: accept both) | Blueprint 13 §2; PRD §14 | Decision 11 |
| 12 | Blueprint status changed from "draft" to "final development blueprint, living reference" | README; PRD header | Decision 11 |

---

## Revision 2 / PRD Draft 2.1

### 1. Product name: Nurtura

| What changed | Where | Why |
|---|---|---|
| Confirmed: "Nurtura" is used everywhere (documents, diagrams, code examples, repository references). A consistency check found no other spellings. | All files | Product-owner decision 1 |

### 2. Messaging costs are included in the subscription

| What changed | Where | Why |
|---|---|---|
| "Whether SMS/WhatsApp costs are included, bundled or passed through" was removed as an open question. Messaging on every supported channel is now **included in the school's subscription**. | PRD §4.16 (new subsection "Messaging is included in the subscription"), §14.1 D14, §14.3 item 10 | Decision 2: not to be left undecided |
| New cost-protection design: cheapest-channel-first routing, fair-use allowance per plan, soft limits that never block critical messages, abuse prevention, monitoring, plan tiers. | Blueprint 07 §3.3 (new); PRD §4.16 | The decision allows recommended usage policies and cost controls |
| `billing.message_usage` reframed from "feeds the pricing decision" to "cost control and fair-use monitoring". | Blueprint 03 §9 | Consistency with the decision |
| Infrastructure cost posture: Nurtura carries messaging cost; prices are set from measured cost per school. | Blueprint 11 §7 | Messaging is now Nurtura's cost |
| New risk R21 (messaging cost overrun). New OD-19 (allowance figures and tiers). Old OD-14 kept (SMS *content* policy, a different question). | Blueprint 13; PRD §13 | Track the new commercial exposure |

### 3. Students under 18, parent custody and transition at 18

| What changed | Where | Why |
|---|---|---|
| **Revised decision D4:** "students have no accounts" became "students under 18 have no independent access; parents and guardians are their digital representatives and hold custody of the student account". | PRD §0, §1.3, §2.2, §4.3, §14.1 | Decision 3 |
| **Age check on every authentication**, token refresh and session validation; anyone under 18 is denied and the denial audited. New D13. | PRD §4.17; blueprint 05 §3.5; TD-19 | Decision 3: "check the relevant age information during authentication" |
| **New student-account lifecycle:** a custodial account (login ID from the Student ID, no credentials) is created with every student and held by guardians. **Handover at 18:** guardian or school management initiates; DOB attested by staff; single-use 7-day code; age re-checked at redemption; the adult sets their own credentials; parent access continues. | PRD §4.17; blueprint 05 §3.5 (state diagram), 06 §3.1 and §3.3 (endpoints), 03 (tables `people.student_account`, `people.student_account_handover`; `app_user.account_kind`; DOB attestation columns) | Decision 3: account lifecycle, checks, permissions and audit |
| **Interpretation to confirm:** "the parent may hand over the existing login details" is implemented as handing over the **login ID plus a single-use handover code**, not a reusable password known to the parent. | PRD §4.17 ("Why a one-time code…"); blueprint 05 §3.5 | Security. A stored or parent-known password could be found by a younger sibling, and would let the parent keep signing in as their adult child after handover. The code achieves the same handover without either risk. **Please confirm or overrule.** |
| Removed: `people.student.user_id` (reserved, always NULL). Replaced by `people.student_account.user_id` with constraints that forbid any user link while custodial. | Blueprint 03 §7 | One clear source of truth for the lifecycle |
| Permissions: new `student.verify_age`, `student_account.handover`, `student_account.suspend`; parent `child.initiate_account_handover`; adult-student self-scoped read permissions; matrix rows added. | Blueprint 05 §6–§7 | Decision 3: permissions |
| Notifications about a minor always go to guardians; after 18 the adult may also receive their own. | Blueprint 07 §3.2; PRD §2.2 | "All student-related communication is directed to the parent" |
| **NDPA implications** listed for legal review (children's data and parental consent, adequacy of DOB attestation, 18+ declaration for adults, parent access to an adult's records, ID document copies, school-initiated handover). Explicitly **not** claimed as compliant. | Blueprint 08 §3.1 (new); PRD §4.17 "Legal caution"; OD-09 expanded | Decision 3: identify implications and flag legal review |
| Safeguarding and threat model updated: "No access under 18" row; new threat T12 (handover abuse). Risk R22. | Blueprint 08 §1, §5; 13 | Consistency |
| Phase placement: custody and age gate in Phase 1 (M2, M4); handover workflow and adult-student view in Phase 2 (M15). New OD-24 asks whether the handover is needed before Phase 2. | Blueprint 12; PRD §11 | Smallest safe Phase 1 that still enforces the rule |
| Mobile and web role lists: no app or sign-in under 18; adult students get a read-only view. | PRD §6.3, §7.6; build prompt §4.2, §4.3, §5.1 | Consistency |
| Open decisions OD-20 (adult-student messaging) and OD-21 (adult-student fee visibility). | Blueprint 13; PRD §14.3 item 17 | Not specified in the decisions |

### 4. Examinations: in school, supervised, time-bound

| What changed | Where | Why |
|---|---|---|
| **New examination architecture document:** principles, timeline model, separate examination and review periods, attempt state machine with a terminal `closed` state, enrolled devices, device-bound attempt tokens, IP allowlists, kiosk client, content delivery rules, bypass controls, audit events, data model, API, required tests. | Blueprint 14 (new); TD-20 | Decision 4: every listed requirement |
| PRD examination philosophy rewritten: the seven-step workflow, the required capabilities, "the review window is not permission for home revision", results without content after closure. Revised D9. | PRD §4.13, §14.1 | Decision 4 |
| **Recommended default: the review opens only after the whole sitting closes**, so early finishers can't pass answers to candidates still writing. | Blueprint 14 §2; OD-22 | Examination integrity; not covered by the decision, so recommended and left open for confirmation |
| Parents and the school see scores, grades and topic analytics after closure, never question content. | Blueprint 14 §1, §4; PRD §4.13 | Reconciles "parents access results" with "no access to completed questions" |
| Exam tables updated (`exam_device`, `exam_sitting` timeline fields, `attempt_token`, `attempt_event`); CBT API updated; CBT token description updated. | Blueprint 03 §11, 05 §4, 06 §3.10 | Consistency |
| New threat T13, risks R23 (integrity) and R24 (school CBT infrastructure); OD-23 (kiosk approach). | Blueprint 08, 13 | Track residual risk |
| Build prompt ExamPrep section rewritten; Scenario D now shows the review window and automatic logout. | Build prompt §5.11, §6; PRD §9.4 | Consistency |

### 5. Capacity figures are planning assumptions

| What changed | Where | Why |
|---|---|---|
| "Design targets" relabelled **"Planning assumptions (proposed capacity targets)"**, with an explicit statement that they are not validated market requirements or customer numbers. | Blueprint README; PRD §5.4 (new paragraph); 13 §3; D15 | Decision 5 |
| **Validation method:** synthetic data at target scale, workload-model load tests (k6), database profiling, capacity and cost model, staged at 10% and 100%, re-run quarterly. | Blueprint 10 §6 (new) | Decision 5: explain how we validate |
| **Scaling only on measured triggers:** a table of steps from the single primary up to regional cells. | Blueprint 11 §8 (new) | Decision 5: no premature distribution |
| New risk R25 (assumptions wrong). | Blueprint 13 | |

### 6. Phase 1 broken into milestones

| What changed | Where | Why |
|---|---|---|
| Phase 1 restructured from 5 broad milestones into **9 sequential milestones (M1–M9)**, each with objective, dependencies, deliverables, acceptance criteria, required automated tests, demonstrable workflow and completion conditions, plus universal "done" conditions. Dependency diagram added. | Blueprint 12 (rewritten); PRD §11; build prompt §10 | Decision 6 |
| Later milestones renumbered (Phase 2 M10–M15, Phase 3 M16–M18, Phase 4 M19–M23). The full vision is retained; nothing was removed. | Blueprint 12, 13, 06, 14 | Consistency after renumbering |

### 7. Technical validation spikes

| What changed | Where | Why |
|---|---|---|
| **New spikes document** with 12 spikes. Each states what it must prove, how it is tested, the adoption criteria and a fallback. Covers authentication and account lifecycle, age verification, RLS isolation, schema and ORM, background jobs, file storage, notification providers, examination timing, and deployment and operating costs, plus ledger posting, offline attendance and PDF rendering. | Blueprint 15 (new); PRD §11 Phase 0 | Decision 7 |
| Spike numbering changed (old S1–S7 → new S1–S12). All references updated. | Blueprint 12, 13 | Consistency |

### 8. Reconciliation and other updates

| What changed | Where | Why |
|---|---|---|
| PRD status set to **Draft 2.1, pending formal approval**; blueprint status set to **Draft, revision 2**. | PRD header; README | Decision 8 |
| README: new documents indexed; TD-19 and TD-20 added; review guidance updated; corrected a wrong section reference (permission matrix is §7, not §5). | Blueprint README | Accuracy |
| Risk register and open decisions rewritten with updated milestone references. Resolved items removed (messaging pricing); new items added (OD-19 to OD-24). | Blueprint 13; PRD §14.3 | Decision 8 |
| Build prompt: TD range, roles, §5.1, §5.3, §5.8, §5.11, tests and build sequence updated. | `AI_AGENT_BUILD_PROMPT.md` | Decision 8 |

### Open decisions at revision 2 (all answered or reassigned in revision 3)

1.  **Confirm the handover-code interpretation** (§3 above).
2.  **OD-22:** default review settings. Recommended: opens after the
    sitting closes; per-question correctness; 20 minutes.
3.  **OD-24:** does the handover at 18 need to exist before Phase 2?
4.  **OD-19:** fair-use messaging allowances and plan tiers (with the
    final prices).
5.  **OD-20 / OD-21:** whether adult students can message the school,
    and whether they see fees.
6.  **OD-09:** legal review of the age and parent-representative model
    (blueprint 08 §3.1).
7.  The remaining items in blueprint 13 §2: providers, region, offline
    attendance, retention, conversation oversight, SMS content policy,
    and others.
