import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { Card, EmptyState, Input, PageHeader } from '../components/ui';
import type { Role } from '../data/types';
import { HEADS, LEADERSHIP, ROLE_LABEL, STAFF_ROLES } from '../domain/access';
import { usePersona } from '../session';

// How things work in Nurtura, and what to do next. Written per role: everyone sees the topics for their own
// role first and can open the rest. Keep this in step with the behaviour it describes.

interface Topic {
  id: string;
  title: string;
  /** Who it is for (shown as a filter and on the topic). */
  roles: Role[];
  summary: string;
  how: string[];
  next: string[];
  link?: { to: string; label: string };
}

const PARENTS: Role[] = ['parent'];
const ALL_STAFF = STAFF_ROLES;

export const TOPICS: Topic[] = [
  {
    id: 'roles',
    title: 'Who can do what',
    roles: ALL_STAFF,
    summary: 'Each person signs in with a role. The role decides what they see and what they can change.',
    how: [
      'Proprietor: oversees every campus. Sees fees, staff and results, decides school settings and marks interest in opportunities. Does not write observations or edit the timetable; those belong to the heads.',
      'Principal and head mistress: run a campus or section. Approve observations’ withdrawal, lesson plans, recognition, admissions, the timetable and opportunity nominations.',
      'Vice principal (academics) and assistant head mistress: timetable, lesson plans, results and exams for their campus. They act for the head but cannot withdraw observations or approve opportunities.',
      'Vice principal (admin): attendance, admissions, staff leave, student accounts and transfers.',
      'Counsellor: can record observations about any child on their campus.',
      'Teacher: their own classes only: register, scores, assignments, lesson plans and observations about children they teach.',
      'Bursar: fees and payments.',
    ],
    next: ['Check a colleague’s role on the Staff page. Schools will be able to define their own roles once the backend is connected.'],
    link: { to: '/staff', label: 'Open Staff' },
  },
  {
    id: 'attendance',
    title: 'Taking the register',
    roles: ['teacher', ...LEADERSHIP, 'proprietor'],
    summary: 'The class teacher (or an assistant class teacher) takes one register a day. The school sets when roll is called and when a pupil counts as late.',
    how: [
      'The register shows the roll-call and late times for the class’s campus and section (set in School settings › Attendance times).',
      'Mark each pupil, or use “Mark the rest present”. You can also scan pupils’ ID cards: a scan before the late time marks present, after it marks late. A scan never overwrites a mark you have already made.',
      'After submitting, a correction needs a reason and keeps the original mark, who changed it and when.',
    ],
    next: ['Take today’s register before the late time.', 'Proprietor: check the times in School settings › Attendance times.'],
    link: { to: '/attendance', label: 'Open Attendance' },
  },
  {
    id: 'cards',
    title: 'ID cards and pickup cards',
    roles: [...ALL_STAFF, ...PARENTS],
    summary: 'Every student has a printable ID card with a QR code; every parent can print a pickup card.',
    how: [
      'The QR code holds only an ID number, no personal details.',
      'Student cards are scanned by staff to take attendance. A printed code never changes, so pupils do not check themselves in with it.',
      'At the gate, staff use “Check a card” on the Students page. A pickup card shows the parent and the children they may collect.',
      'Handheld scanners work everywhere. Camera scanning works in Chrome and Edge; on other browsers, type the ID instead.',
    ],
    next: ['Proprietor, heads and the admin deputy: print a student’s card from their profile (ID card).', 'Parents: print your child’s ID card and your pickup card from My children.'],
    link: { to: '/students', label: 'Open Students' },
  },
  {
    id: 'observations',
    title: 'Observations',
    roles: [...LEADERSHIP, 'counsellor', 'teacher', 'proprietor'],
    summary: 'Short, dated notes about what a child did: a strength, an interest or a need. They describe; they never label or predict.',
    how: [
      'Who can write: a teacher about children in a class they teach; the principal, head mistress, deputies and the counsellor about any child on their campus. The proprietor reads but does not write.',
      '“Staff only” notes stay in the school. “Also the child’s parents” shows the current wording to the parents.',
      'Updating keeps the earlier wording in the history.',
      'Removing: a note parents have never seen can be deleted by its author or the head. Once parents could see it, only the principal or head mistress can withdraw it, with a reason. It is hidden from everyone but stays in the record.',
    ],
    next: ['Record one specific thing you saw, and a next step.', 'If you shared something by mistake, ask the head to withdraw it.'],
    link: { to: '/development', label: 'Open Development' },
  },
  {
    id: 'portfolio',
    title: 'Portfolio',
    roles: [...LEADERSHIP, 'counsellor', 'teacher', 'proprietor', 'parent'],
    summary: 'A record of a child’s work and achievements (projects, competitions, certificates), each verified by a member of staff.',
    how: [
      'Staff add items for children they may observe. Each item shows who verified it.',
      'Inside the school, staff can see the portfolio. Sharing outside the school (another school during a transfer, an event organiser) needs the parent’s agreement for each item.',
      'Staff press “Ask parent to share”; the parent answers yes or no on the Development page. Only items the parent agreed to go with a record transfer.',
      'Opportunity outcomes (for example finalist or winner) can be added to the portfolio automatically.',
    ],
    next: ['Teachers: add this term’s best project for each child.', 'Parents: answer any sharing requests on the Development page.'],
    link: { to: '/development', label: 'Open Development' },
  },
  {
    id: 'recognition',
    title: 'Recognition and awards',
    roles: [...LEADERSHIP, 'teacher', 'proprietor', 'parent'],
    summary: 'Celebrating children fairly, with published criteria, and always decided by a person.',
    how: [
      'Rule-based awards (e.g. full attendance): leadership presses “Check who qualifies” and the system suggests every child who meets the published criteria.',
      'Nomination awards (e.g. kindness, leadership): a teacher nominates a child they teach and says what the child did.',
      'The principal, head mistress, an academic deputy or the proprietor decides each one. Saying no needs a reason, so decisions stay consistent.',
      'Parents see only awards that were given.',
    ],
    next: ['Leadership: review the “Waiting for your decision” list each week.'],
    link: { to: '/development', label: 'Open Development' },
  },
  {
    id: 'opportunities',
    title: 'Opportunities (competitions and programmes)',
    roles: ['proprietor', ...HEADS, 'teacher', 'parent', 'adult_student'],
    summary: 'Verified events in your area that your students could take part in. The school decides; organisers never contact children directly.',
    how: [
      'Both the proprietor and the principal or head mistress see every opportunity. Either can press “We’re interested”. If the school is not interested, do nothing.',
      'The principal or head mistress shares it with the teachers who should discuss it, not every teacher, with a short note.',
      'Those teachers discuss it on the opportunity page and suggest students, saying why.',
      'The head approves a suggestion (the parent is then asked for consent) or turns it down with a reason. Parents never hear about suggestions that are not approved.',
      'The school registers the child with the organiser itself, giving only name, age, class and school, then presses “Mark registered”. After the event, record the outcome.',
    ],
    next: ['Proprietor or head: mark the events you want to pursue.', 'Head: share each one with the right teachers.', 'Teachers: suggest students before the deadline.', 'Parents: answer consent requests promptly.'],
    link: { to: '/opportunities', label: 'Open Opportunities' },
  },
  {
    id: 'timetable',
    title: 'Timetable',
    roles: [...HEADS, 'vice_principal_academic', 'assistant_head_mistress', 'teacher', 'proprietor'],
    summary: 'Eight 40-minute lessons a day, Monday to Friday. The principal, head mistress or academic deputy builds it; everyone else views it.',
    how: [
      '“Generate timetable” builds a campus’s week from your rules: lessons a week per subject (by section), the most lessons of one subject a day, and days a teacher is not in school.',
      'It never double-books a teacher or class, and keeps lessons at other campuses fixed, so shared teachers are safe.',
      'Preview first. If some lessons cannot fit, the preview lists them; loosen a rule or apply anyway and place those by hand.',
      'Applying replaces that campus’s timetable, including lessons changed by hand. Select any lesson to change it; a change that would double-book a teacher is refused.',
    ],
    next: ['Set up “Who teaches what” in School settings first: the generator uses it.', 'Generate, preview, then apply.'],
    link: { to: '/timetable', label: 'Open Timetable' },
  },
  {
    id: 'lesson-plans',
    title: 'Lesson plans',
    roles: [...HEADS, 'vice_principal_academic', 'assistant_head_mistress', 'teacher', 'proprietor'],
    summary: 'Teachers plan each week’s lessons; leadership reviews them.',
    how: [
      'Teachers save a draft, then submit it for review.',
      'A reviewer approves it, or returns it with a note saying what to change. You cannot review your own plan.',
      'A message confirms each action. A returned plan shows the reviewer’s note; edit it and submit again.',
    ],
    next: ['Teachers: submit next week’s plans by Friday.', 'Reviewers: clear the “Submitted” list.'],
    link: { to: '/lesson-plans', label: 'Open Lesson plans' },
  },
  {
    id: 'exams',
    title: 'Computer-based exams and ExamPrep',
    roles: ['proprietor', ...LEADERSHIP, 'teacher'],
    summary: 'School tests and WAEC, NECO and JAMB practice, written on the school’s registered computers. The server keeps the time.',
    how: [
      'Teachers write questions in the Question bank (objective, fill the gap or theory) and build a paper from them, then submit it for approval.',
      'A head or the VP (academics) approves the paper, which locks it, or returns it with a note. Nobody approves their own paper.',
      'The head, the VP (academics) or the exam officer schedules an approved paper: date, start time, late entry, candidates and an exam password. A head gives a teacher the exam officer duty on their Staff profile.',
      'At the start, the invigilator reads out the password from the console. Each candidate types it with their full name at a registered desk and confirms their details. Invigilators can give extra time, void an attempt or close the sitting.',
      'After the sitting closes, objective and fill-the-gap answers are marked automatically. The paper’s author, its subject teacher or an approver marks theory answers, question by question.',
      'Once marking is complete, results can be released: parents of the class are told, and students aged 18+ see their own. For a school exam that counts towards a CA or the exam, “Send to results” writes the scaled marks into the Results page after you check the preview.',
    ],
    next: ['Teachers: submit papers well before the test day.', 'Exam officer: schedule approved papers and register enough desks.', 'Markers: mark theory answers, then release.'],
    link: { to: '/exams', label: 'Open Exams' },
  },
  {
    id: 'analytics',
    title: 'Analytics and asking questions',
    roles: ['proprietor', ...LEADERSHIP, 'teacher'],
    summary: 'Figures straight from the records, plus a question builder for questions like “top 10 students in a class”.',
    how: [
      'Ask a question: choose what you want (top students, students below a mark, class averages, most absent, missing scores, or fee balances for finance), then the subject or measure, how many and which class.',
      'Rule-based, not AI: only questions the records can answer exactly are offered, and the same question always gives the same answer. Ties share a rank.',
      'Teachers can only ask about the classes they teach. Fee balances are shown to the proprietor only.',
      'Early-warning prompts suggest a conversation; they never label a child or trigger anything automatically.',
    ],
    next: ['Try “Students without a score yet” before report cards.'],
    link: { to: '/analytics', label: 'Open Analytics' },
  },
  {
    id: 'fees',
    title: 'Fees and invoice history',
    roles: ['proprietor', 'bursar', ...LEADERSHIP, 'teacher', 'parent', 'adult_student'],
    summary: 'Every invoice and payment for a student, grouped by the term it is for, so no term is missed.',
    how: [
      'Parents pay into the school’s bank account, then upload the transfer details. Nurtura never handles money.',
      'The bursar confirms each payment against the bank statement; only then does it appear, with a receipt number. A payment goes toward the oldest term still owing.',
      'Each term shows what was billed, what was paid and what is owing.',
      'Who sees a student’s fees: the proprietor, bursar, leadership, the child’s own class teacher, the parents, and the student once they are 18 with an account.',
    ],
    next: ['Parents: upload proof as soon as you pay.', 'Bursar: confirm or query uploaded payments daily.'],
    link: { to: '/fees', label: 'Open Fees' },
  },
  {
    id: 'admissions',
    title: 'Admissions and bulk upload',
    roles: ['proprietor', ...HEADS, 'vice_principal_admin'],
    summary: 'From application to enrolment. Enrolling creates the student record, links the parent and raises this term’s fees.',
    how: [
      'Steps: application → assessment (optional) → offer → accepted → enrol into a class.',
      'Bulk upload: download the template, fill one row per child, save as CSV and upload. Each row is checked first; rows with problems are listed with the reason and skipped, the rest become applications.',
      'Middle name, religion and denomination are optional. Religion is sensitive: collect it only if the family wants to share it; only leadership sees it.',
    ],
    next: ['Upload your new intake list, then book assessments.'],
    link: { to: '/admissions', label: 'Open Admissions' },
  },
  {
    id: 'class-teachers',
    title: 'Class teachers and assistants',
    roles: ['proprietor', ...HEADS],
    summary: 'Each class has one lead class teacher and can have assistant class teachers.',
    how: [
      'Set the lead in School settings › Classes, then “Add assistants”.',
      'Assistants take the register and see the class like the lead.',
      'The lead alone writes the report-card comment, so each report has one signature.',
    ],
    next: ['Check every class has a lead before the term starts.'],
    link: { to: '/settings', label: 'Open School settings' },
  },
  {
    id: 'transfers',
    title: 'Moving to another school',
    roles: ['proprietor', ...HEADS, 'vice_principal_admin', 'parent'],
    summary: 'A student’s records move to another Nurtura school only with the parent’s agreement.',
    how: [
      'Start from the student’s profile (Transfer) or the Transfers page, and choose what to include.',
      'The parent agrees or declines. Fees, staff notes and anything staff-only never leave the school.',
      'Portfolio items go only if the parent agreed to share each one.',
    ],
    next: ['Parents: answer transfer requests on the Transfers page.'],
    link: { to: '/transfers', label: 'Open Transfers' },
  },
  {
    id: 'messages',
    title: 'Messages with parents',
    roles: ['proprietor', ...LEADERSHIP, 'counsellor', 'teacher', 'parent'],
    summary: 'Parents can write at any time; the school replies within its communication hours.',
    how: [
      'Messages to the office are assigned to a member of staff.',
      'Anyone can escalate a conversation to the head of the campus, and anyone can report a safeguarding concern; a reported conversation stays open until leadership has reviewed it.',
    ],
    next: ['Reply to waiting messages before the end of each school day.'],
    link: { to: '/messages', label: 'Open Messages' },
  },
];

export function GuidePage() {
  const persona = usePersona();
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const term = query.trim().toLowerCase();
  const shown = TOPICS.filter((topic) => (all || topic.roles.includes(persona.role)) && (!term || `${topic.title} ${topic.summary} ${topic.how.join(' ')} ${topic.next.join(' ')}`.toLowerCase().includes(term)));

  return (
    <>
      <PageHeader title="Guide" subtitle={`How things work in Nurtura, and what to do next. Showing ${all ? 'every topic' : `topics for ${ROLE_LABEL[persona.role].toLowerCase()}s`}.`} />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label className="relative min-w-60 flex-1">
          <span className="sr-only">Search the guide</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search, e.g. portfolio, late, withdraw" className="pl-9" />
        </label>
        <div role="tablist" aria-label="Which topics" className="flex gap-1 rounded-xl border border-line bg-white p-1">
          {([[false, 'For my role'], [true, 'All topics']] as const).map(([showAll, tabLabel]) => (
            <button key={tabLabel} role="tab" aria-selected={all === showAll} onClick={() => setAll(showAll)} className={clsx('min-h-9 rounded-lg px-4 text-sm font-medium', all === showAll ? 'bg-brand-700 text-white' : 'hover:bg-canvas')}>{tabLabel}</button>
          ))}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="Guide topics" className="hidden lg:block">
          <ul className="sticky top-24 space-y-1 text-sm">
            {shown.map((topic) => <li key={topic.id}><a href={`#${topic.id}`} className="block rounded-lg px-3 py-1.5 hover:bg-white">{topic.title}</a></li>)}
          </ul>
        </nav>
        <div className="space-y-6">
          {shown.length === 0 && <EmptyState title="Nothing matches">Try another word, or choose “All topics”.</EmptyState>}
          {shown.map((topic) => (
            <Card key={topic.id} className="scroll-mt-24 p-5">
              <section id={topic.id} aria-labelledby={`${topic.id}-title`} className="space-y-3">
                <div>
                  <h2 id={`${topic.id}-title`} className="text-lg font-semibold">{topic.title}</h2>
                  <p className="text-sm text-muted">{topic.summary}</p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold">How it works</h3>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{topic.how.map((step) => <li key={step}>{step}</li>)}</ul>
                </div>
                <div className="rounded-lg bg-brand-50 px-4 py-3">
                  <h3 className="text-sm font-semibold text-brand-800">What to do next</h3>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{topic.next.map((nextStep) => <li key={nextStep}>{nextStep}</li>)}</ul>
                </div>
                <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span>For: {topic.roles.map((role) => ROLE_LABEL[role]).join(', ')}</span>
                  {topic.link && <Link to={topic.link.to} className="font-semibold text-brand-700 hover:underline">{topic.link.label}</Link>}
                </p>
              </section>
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}

/** A small "How this works" link to a guide topic, for pages whose rules are not obvious. */
export function GuideLink({ topic }: { topic: string }) {
  return <Link to="/guide" hash={topic} className="text-sm font-semibold text-brand-700 hover:underline">How this works</Link>;
}

