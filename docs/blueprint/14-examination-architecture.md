# 14 — Examination Architecture (CBT, JAMB/WAEC/NECO mocks, ExamPrep)

Product rules: PRD §4.13. In summary, **all examination and ExamPrep
activity happens in school (or a designated examination centre) under
supervision.** Questions are accessible only during the examination and
an optional, separately configured review window. After that, access
ends for good.

Nurtura is not a home-revision or open practice platform. The aim is
discipline, examination integrity, accountability and measurable
improvement across sittings.

## 1. Principles

1.  **Server-authoritative time.** Every start, deadline, close and
    review expiry is computed and enforced on the server from the
    server clock (NTP-synchronised). The device clock is never trusted.
    The client only displays a countdown derived from server values.
2.  **Supervised start only.** A sitting is opened, and each
    candidate's attempt started, only by an invigilator (a staff user
    with `exam.invigilate`) after confirming identity physically. There
    is no self-start, no student login and no home access.
3.  **Two separate periods.**
    -   **Examination period:** answering questions.
    -   **Review period:** inspecting one's own performance, read-only.

    They are configured separately. Review is optional, and a review
    duration of 0 means no review.
4.  **Time-boxed content access.** Question content is served only to
    the bound attempt, only inside its examination or review period,
    and only to its registered device. Outside those periods every
    content endpoint refuses (`403 exam.access_window_closed`).
5.  **Automatic closure.** When the review period expires (or the
    examination ends with no review), the attempt token is revoked. The
    exam client clears the content from screen and memory and returns
    to the locked "Session ended" screen: the student is logged out.
6.  **Results without content.** After closure, parents and the school
    see scores, grades and topic-level performance (released by the
    school). Question text, options and correct answers are visible
    only to authorised staff (`exam.author`) and never to students or
    parents outside the review window.
7.  **Proportionate, honest controls.** We combine server enforcement,
    device and network restrictions and supervision. We do not claim a
    browser can prevent all cheating (PRD §4.13).

## 2. Timeline model

```mermaid
flowchart LR
  A[Sitting scheduled] --> B[Opens: scheduled_start]
  B --> C[Invigilator starts candidate attempt<br/>allowed until entry_closes_at]
  C --> D[Examination period<br/>deadline = min started_at + duration + extension,<br/>hard_close_at]
  D -->|submit or deadline| E{Review configured?}
  E -->|no| X[Attempt closed: token revoked, logged out]
  E -->|yes| F[Waiting screen: no questions<br/>until the whole sitting closes]
  F --> G[Review period, read-only<br/>review_closes_at = review_start + review_duration]
  G -->|expiry| X
```

| Field (sitting) | Meaning |
|---|---|
| `scheduled_start` | Earliest moment attempts may start |
| `entry_closes_at` | Latest moment an invigilator may start a candidate (late-entry cut-off) |
| `duration_minutes` | Answering time per candidate |
| `hard_close_at` | Absolute end of the examination for everyone. No answers are accepted after it, whatever the extensions. |
| `review_enabled` | Whether a review period follows. It **always opens only after the whole sitting closes** (decided). |
| `review_duration_minutes` | Length of the review period (default 20) |
| `review_detail` | What review shows: `score_only` / `per_question_correctness` (default) / `correct_answers_and_explanations` |

| Field (attempt) | Meaning |
|---|---|
| `started_at`, `started_by` | Server time and invigilator |
| `extension_seconds`, `extension_reason` | Invigilator-granted (for example a verified power outage or an approved accommodation). Audited. Never extends beyond `hard_close_at`. |
| `deadline_at` | `min(started_at + duration + extension, hard_close_at)`, recomputed on server only |
| `submitted_at` / `auto_submitted_at` | Candidate submission or server auto-submission at the deadline |
| `review_opens_at`, `review_closes_at` | `review_opens_at` = the sitting's actual close time; `review_closes_at` = that + review duration |
| `closed_at`, `close_reason` | `review_expired`, `no_review`, `invigilator_ended`, `voided` |

**Decided (product owner): the review opens only after the whole
sitting has closed**, so students who finish early cannot share answers
with candidates still writing. The sequence for every candidate:

1.  The examination begins at its scheduled time.
2.  The candidate answers within their allocated duration.
3.  When the duration expires (or they submit), **questions are no
    longer accessible.** The device shows a waiting screen with no
    content.
4.  The sitting stays open until it officially closes: at
    `hard_close_at`, or earlier when the invigilator closes it after
    every candidate has finished.
5.  Only then does the review window open for everyone (if enabled).
6.  During review, candidates inspect their performance read-only.
7.  When the review period expires, access ends, the page closes and
    the candidate is logged out.
8.  Questions and review materials are never accessible again, from
    home or anywhere.

The duration, sitting closure and review expiry are all enforced on the
server. Front-end restrictions alone are never relied on.

**Attempt state machine** (server-side; every transition is audited):

```mermaid
stateDiagram-v2
  [*] --> not_started
  not_started --> in_progress: invigilator starts
  in_progress --> submitted: candidate submits
  in_progress --> submitted: deadline reached, auto-submit
  submitted --> awaiting_review: review configured
  submitted --> closed: no review
  awaiting_review --> in_review: review opens
  in_review --> closed: review expires
  in_progress --> closed: invigilator voids, reason required
  closed --> [*]
```

There is no transition out of `closed`. A closed attempt can never be
reopened by anyone. A genuine retake is a **new attempt in a new
sitting**, scheduled by the school.

## 3. Devices, sessions and network

| Control | Design |
|---|---|
| Exam devices | School administrators **enrol** devices (laptops, tablets or desktops in the CBT room) once. Each gets a device credential bound to the tenant and campus. Only enrolled devices can host attempts. |
| Candidate session | When the invigilator starts an attempt, the server issues an **attempt token** bound to (attempt, enrolled device, sitting). It expires at `review_closes_at` (or `deadline_at` with no review). It is not a login and grants nothing outside `/v1/cbt/attempts/{id}`. |
| One device per attempt | Moving an attempt to another device (for example after hardware failure) needs the invigilator, revokes the old token and is audited. Time keeps running. |
| Network restriction | Optional per campus, **recommended for examination centres**: attempt endpoints accept requests only from the campus's allowlisted public IP ranges. A token copied to a home network fails. |
| Kiosk client | The CBT client runs as a locked-down full-screen route: managed Chrome kiosk on Windows or ChromeOS, Android lock-task mode, iPad Guided Access. A dedicated "safe exam browser" integration is evaluated in spike S8. On close it clears all state and shows the locked screen. |
| Caching | Exam responses send `Cache-Control: no-store`. No service-worker caching. Content is never written to local storage. |

## 4. Content delivery and review

-   **During the examination:**
    -   Questions are delivered per section or per question, never as a
        whole paper with answers.
    -   **Answer keys never reach the client.**
    -   Question and option order are randomised per candidate where
        configured.
    -   The candidate's name and Student ID are watermarked on screen to
        discourage photographs.
-   **Autosave:** each answer is saved immediately (idempotent `PUT`).
    Answers received after `deadline_at` plus a small network grace
    (5 seconds) are rejected and recorded as late.
-   **Reconnection:** after a network or power interruption, the
    candidate resumes on the same enrolled device while time continues
    (server time). The invigilator may grant an audited extension for a
    verified outage.
-   **Review period:** read-only. Shows what `review_detail` permits:
    -   score
    -   per-question correctness
    -   correct answers and explanations
    -   topic breakdown

    No answers can be changed. A countdown shows the time left.
-   **After closure:**
    -   Students: no access at all.
    -   Parents (through their own account) and the school: scores,
        grades, subject and topic analytics and trends across attempts,
        released according to the grading module.
    -   Question content: staff with `exam.author` only.

## 5. Bypass attempts and responses

| Attempt | Prevention / detection |
|---|---|
| Changing the device clock | Irrelevant: server time only |
| Opening the exam from home | No credentials exist; attempt tokens are device-bound, IP-restricted (where enabled) and expire |
| Re-opening a finished exam or review | `closed` is terminal; tokens revoked; content endpoints refuse after close |
| Sharing an attempt token | Bound to the enrolled device credential; a second device is refused and flagged |
| Early finisher leaks answers | Review opens only after the whole sitting closes; answer keys never sent during the exam |
| Leaving the kiosk or switching apps | Kiosk mode; focus loss is reported by the client and shown to the invigilator as a flag (not as proof of cheating) |
| Photographing screens | Watermark, randomisation, invigilation. Cannot be fully prevented. |
| Staff misuse (starting attempts for absent students, extending unfairly) | `exam.invigilate` required; every action audited with reason; sitting report for leadership |
| Scraping question banks | Content served per attempt only; rate limits; access audit |

## 6. Audit events (examinations)

Every one of these is written in the same transaction as the action:

-   sitting created, edited, opened and closed
-   device enrolled, revoked
-   attempt started (by whom, on which device, from which IP)
-   attempt moved to another device
-   extension granted (with reason)
-   answer saved (stored compactly, not as a separate audit row per
    keystroke)
-   late answer rejected
-   submitted / auto-submitted
-   review opened, closed
-   focus-loss flags
-   attempt voided (with reason)
-   any access refused because the window was closed
-   staff access to question banks

## 7. Data model additions

Extends [03](03-database-design.md) §11 (exams schema). All tables are
tenant-owned and campus-scoped, except the platform content packs.

| Table | Key columns |
|---|---|
| `exams.exam_device` | campus, label, credential_hash, enrolled_by, enrolled_at, revoked_at |
| `exams.exam_sitting` | campus, exam_paper, room, scheduled_start, entry_closes_at, duration_minutes, hard_close_at, review_enabled, review_duration_minutes, review_detail, ip_allowlist_required, status (`scheduled`/`open`/`closed`), opened_by, closed_by |
| `exams.sitting_invigilator` | sitting, staff_id |
| `exams.candidate_attempt` | sitting, student, device, started_at, started_by, extension_seconds, extension_reason, deadline_at, submitted_at, auto_submitted_at, review_opens_at, review_closes_at, state, closed_at, close_reason, score, `UNIQUE (sitting, student)` |
| `exams.attempt_token` | attempt, device, token_hash, expires_at, revoked_at |
| `exams.candidate_answer` | attempt, question, response, saved_at (server), late (bool). Partitioned by month. |
| `exams.attempt_event` | attempt, kind (`focus_lost`, `device_moved`, `reconnected`, `late_answer_rejected`, …), at, details. Append-only. |

**Database constraints:**

-   `deadline_at <= hard_close_at`.
-   `state = 'closed'` is final, enforced by a trigger that forbids any
    update to a closed attempt except by the archival job.

## 8. API surface

| Method & path | Who | Notes |
|---|---|---|
| School`/exam-devices` (POST, DELETE) | `exam.schedule` | Device enrolment and revocation |
| School`/exam-sittings` (CRUD) | `exam.schedule` | Validates the timeline fields |
| POST School`/exam-sittings/{id}/opening`, …`/closing` | `exam.invigilate` | |
| POST School`/exam-sittings/{id}/candidates/{studentId}/attempts` | `exam.invigilate` | Starts the attempt on a given enrolled device; returns the attempt token to that device only |
| POST …`/attempts/{id}/extensions`, …`/device-moves`, …`/voids` | `exam.invigilate` | Reason required |
| GET `/v1/cbt/attempts/{id}` | Attempt token | Returns server time, state, `deadline_at`, review times and the current section (never answer keys while in progress) |
| PUT `/v1/cbt/attempts/{id}/answers/{questionId}` | Attempt token | Autosave; rejected after the deadline |
| POST `/v1/cbt/attempts/{id}/submission` | Attempt token | |
| GET `/v1/cbt/attempts/{id}/review` | Attempt token | Only while `in_review`; content per `review_detail` |
| GET School`/exam-sittings/{id}/report` | Leadership, `exam.schedule` | Attendance, timings, extensions, flags |
| GET `/me/children/{studentId}/exam-results` | Parent link | Scores and topic analytics only, no question content |

## 9. Required tests

-   **Property tests on timing:** for any start, extension and close
    combination, the deadline never exceeds `hard_close_at`, the review
    never opens before the whole sitting has closed, and closed is terminal.
-   **Clock tests:** a simulated server clock (injected) advances
    through deadlines. Answers after deadline plus grace are rejected.
    The auto-submit job fires exactly once.
-   **Access tests:**
    -   every `/cbt` endpoint returns 403 after close
    -   tokens fail on a non-enrolled device and from a non-allowlisted
        IP
    -   parents never receive question content
-   **End-to-end (Playwright, kiosk route):** a sitting runs through
    start → answer → auto-submit → review → automatic logout. Reloading
    after logout shows the locked screen.
-   **Load:** a 500-candidate sitting starting within 5 minutes with
    autosave traffic (spike S8).

## 10. Phase and later capabilities

-   Built in **Phase 2 (M15)**. Traditional score entry for paper
    exams remains in Phase 1 (grading).
-   **Local-network CBT** (Phase 4, M23): an on-premises exam host for
    centres with weak internet. It applies the same timing and closure
    rules locally and syncs attempts and audit records back. Its clock
    is synchronised and audited.
