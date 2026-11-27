import type { CapabilityKey } from '@nurtura/capabilities';
import type { Persona, Role, StaffDuty, StaffRole } from '../data/types';

// UI-side mirror of the permission matrix (blueprint doc 05 §7). It only decides what to show;
// the backend remains authoritative once it exists.

export type Action =
  | 'attendance.view'
  | 'attendance.mark'
  | 'attendance.correct'
  | 'assignment.create'
  | 'fees.view_school'
  | 'fees.confirm_payment'
  | 'fees.submit_evidence'
  /** A single student's invoices and payments (profile and print). Form teachers get it via `canSeeStudentFees`. */
  | 'fees.view_student'
  | 'students.view'
  | 'students.print_id'
  | 'announcement.publish'
  | 'announcement.emergency'
  | 'results.enter'
  | 'results.view_progress'
  | 'messages.office'
  | 'settings.manage'
  | 'accounts.activate'
  | 'support.access.approve'
  | 'subscription.view'
  | 'staff.view'
  | 'staff.manage'
  | 'leave.approve'
  | 'leave.request'
  | 'classes.view'
  | 'admissions.manage'
  | 'timetable.edit'
  | 'lesson_plan.submit'
  | 'lesson_plan.review'
  | 'exam.invigilate'
  /** Write questions and draft papers. */
  | 'exam.author'
  /** Approve (lock) or return a submitted paper. */
  | 'exam.approve'
  /** Schedule sittings and set their passwords. Also granted by the exam officer duty. */
  | 'exam.schedule'
  /** Record observations about any child on the campus (teachers: only children they teach). */
  | 'observation.record_any'
  /** Withdraw an observation that parents have already seen (kept in the record, hidden from view). */
  | 'observation.withdraw'
  | 'recognition.decide'
  | 'opportunity.interest'
  | 'opportunity.suggest'
  | 'opportunity.approve'
  | 'analytics.query';

/** Heads of a campus or section: the principal (secondary) and the head mistress (nursery and primary). */
export const HEADS: Role[] = ['principal', 'head_mistress'];
/** Deputies: they act for a head in their area but do not replace them. */
export const DEPUTIES: Role[] = ['vice_principal_admin', 'vice_principal_academic', 'assistant_head_mistress'];
export const LEADERSHIP: Role[] = [...HEADS, ...DEPUTIES];
/** Staff roles that have a staff record (everyone except parents and adult students). */
export const STAFF_ROLES: Role[] = ['proprietor', ...LEADERSHIP, 'counsellor', 'teacher', 'bursar'];

/** The sign-in role a staff record carries. Administrators and non-teaching staff have no Nurtura role yet. */
export const ROLE_OF_STAFF: Record<StaffRole, Role | null> = {
  Proprietor: 'proprietor',
  Principal: 'principal',
  'Head Mistress': 'head_mistress',
  'Vice Principal (Admin)': 'vice_principal_admin',
  'Vice Principal (Academics)': 'vice_principal_academic',
  'Assistant Head Mistress': 'assistant_head_mistress',
  Counsellor: 'counsellor',
  Teacher: 'teacher',
  Bursar: 'bursar',
  Administrator: null,
  'Non-teaching': null,
};

export const ROLE_LABEL: Record<Role, string> = {
  proprietor: 'Proprietor',
  principal: 'Principal',
  head_mistress: 'Head mistress',
  vice_principal_admin: 'Vice principal (admin)',
  vice_principal_academic: 'Vice principal (academics)',
  assistant_head_mistress: 'Assistant head mistress',
  counsellor: 'Counsellor',
  teacher: 'Teacher',
  bursar: 'Bursar',
  parent: 'Parent',
  adult_student: 'Student 18+',
};

const HEAD_ACTIONS: Action[] = ['attendance.view', 'attendance.mark', 'attendance.correct', 'students.view', 'students.print_id', 'fees.view_student', 'announcement.publish', 'announcement.emergency', 'results.view_progress', 'messages.office', 'accounts.activate', 'support.access.approve', 'staff.view', 'staff.manage', 'leave.approve', 'classes.view', 'admissions.manage', 'timetable.edit', 'lesson_plan.review', 'exam.invigilate', 'exam.author', 'exam.approve', 'exam.schedule', 'observation.record_any', 'observation.withdraw', 'recognition.decide', 'opportunity.interest', 'opportunity.approve', 'analytics.query'];
// Academic deputies: teaching and learning (timetable, lesson plans, results, exams).
const ACADEMIC_DEPUTY: Action[] = ['attendance.view', 'attendance.correct', 'students.view', 'fees.view_student', 'announcement.publish', 'results.view_progress', 'staff.view', 'classes.view', 'timetable.edit', 'lesson_plan.review', 'exam.invigilate', 'exam.author', 'exam.approve', 'exam.schedule', 'observation.record_any', 'recognition.decide', 'leave.request', 'analytics.query'];

const ROLE_ACTIONS: Record<Role, Action[]> = {
  // The proprietor oversees; day-to-day academic records (timetable, observations) belong to the heads.
  proprietor: ['attendance.view', 'fees.view_school', 'fees.view_student', 'students.view', 'students.print_id', 'announcement.publish', 'announcement.emergency', 'results.view_progress', 'messages.office', 'settings.manage', 'accounts.activate', 'support.access.approve', 'subscription.view', 'staff.view', 'staff.manage', 'leave.approve', 'classes.view', 'admissions.manage', 'lesson_plan.review', 'exam.invigilate', 'exam.author', 'recognition.decide', 'opportunity.interest', 'analytics.query'],
  principal: HEAD_ACTIONS,
  head_mistress: HEAD_ACTIONS,
  vice_principal_academic: ACADEMIC_DEPUTY,
  assistant_head_mistress: ACADEMIC_DEPUTY,
  // Admin deputy: discipline, attendance, admissions, staff welfare and records.
  vice_principal_admin: ['attendance.view', 'attendance.mark', 'attendance.correct', 'students.view', 'students.print_id', 'fees.view_student', 'announcement.publish', 'messages.office', 'accounts.activate', 'staff.view', 'leave.approve', 'classes.view', 'admissions.manage', 'observation.record_any', 'leave.request', 'analytics.query'],
  // Counsellors see children across classes, so they may observe any child on their campus.
  counsellor: ['students.view', 'observation.record_any', 'leave.request'],
  teacher: ['attendance.view', 'attendance.mark', 'assignment.create', 'students.view', 'announcement.publish', 'results.enter', 'leave.request', 'lesson_plan.submit', 'exam.invigilate', 'exam.author', 'opportunity.suggest', 'analytics.query'],
  bursar: ['fees.view_school', 'fees.view_student', 'fees.confirm_payment', 'students.view', 'leave.request'],
  parent: ['fees.submit_evidence'],
  // Adult students (18+, activated): read-only access to their own records and fees.
  adult_student: [],
};

/** What each duty adds on top of the sign-in role. */
const DUTY_ACTIONS: Record<StaffDuty, Action[]> = { exam_officer: ['exam.schedule', 'exam.invigilate'] };

export const can = (persona: Persona, action: Action): boolean => ROLE_ACTIONS[persona.role].includes(action) || !!persona.duties?.some((duty) => DUTY_ACTIONS[duty].includes(action));
export const isHead = (persona: Persona): boolean => HEADS.includes(persona.role);
export const isLeader = (persona: Persona): boolean => LEADERSHIP.includes(persona.role);

/** A student's fees: finance and leadership, plus the child's own form (class) teacher. */
export const canSeeStudentFees = (persona: Persona, classGroupId: string): boolean => can(persona, 'fees.view_student') || formClassIds(persona).includes(classGroupId);

export interface NavItem {
  key: string;
  label: string;
  to: string;
  roles: Role[];
  /** Set for modules not yet built in the front end: shown as a labelled Planned preview. */
  planned?: CapabilityKey;
}

export const NAV: NavItem[] = [
  { key: 'overview', label: 'Overview', to: '/overview', roles: ['proprietor', ...LEADERSHIP, 'bursar'] },
  { key: 'my-class', label: 'My classes', to: '/my-class', roles: ['teacher'] },
  { key: 'children', label: 'My children', to: '/children', roles: ['parent'] },
  { key: 'me', label: 'My dashboard', to: '/me', roles: ['adult_student'] },
  { key: 'analytics', label: 'Analytics', to: '/analytics', roles: ['proprietor', ...LEADERSHIP, 'teacher'] },
  { key: 'campuses', label: 'Campuses', to: '/campuses', roles: ['proprietor'] },
  { key: 'classes', label: 'Classes', to: '/classes', roles: ['proprietor', ...LEADERSHIP] },
  { key: 'students', label: 'Students', to: '/students', roles: ['proprietor', ...LEADERSHIP, 'counsellor', 'teacher', 'bursar'] },
  { key: 'admissions', label: 'Admissions', to: '/admissions', roles: ['proprietor', ...HEADS, 'vice_principal_admin'] },
  { key: 'timetable', label: 'Timetable', to: '/timetable', roles: ['proprietor', ...LEADERSHIP, 'counsellor', 'teacher', 'parent', 'adult_student'] },
  { key: 'lesson-plans', label: 'Lesson plans', to: '/lesson-plans', roles: ['proprietor', ...LEADERSHIP, 'teacher'] },
  { key: 'development', label: 'Development', to: '/development', roles: ['proprietor', ...LEADERSHIP, 'counsellor', 'teacher', 'parent'] },
  { key: 'boarding', label: 'Boarding', to: '/boarding', roles: ['proprietor', ...HEADS, 'vice_principal_admin', 'parent'] },
  { key: 'transfers', label: 'Transfers', to: '/transfers', roles: ['proprietor', ...HEADS, 'vice_principal_admin', 'parent'] },
  { key: 'library', label: 'Library and stores', to: '/library', roles: ['proprietor', ...LEADERSHIP, 'teacher'] },
  { key: 'transport', label: 'Transport', to: '/transport', roles: ['proprietor', ...HEADS, 'vice_principal_admin', 'parent'] },
  { key: 'staff', label: 'Staff', to: '/staff', roles: ['proprietor', ...HEADS, 'vice_principal_admin'] },
  { key: 'student-accounts', label: 'Student accounts', to: '/student-accounts', roles: ['proprietor', ...HEADS, 'vice_principal_admin'] },
  { key: 'attendance', label: 'Attendance', to: '/attendance', roles: ['proprietor', ...LEADERSHIP, 'teacher'] },
  { key: 'assignments', label: 'Assignments', to: '/assignments', roles: [...LEADERSHIP, 'teacher', 'parent'] },
  { key: 'fees', label: 'Fees', to: '/fees', roles: ['proprietor', 'bursar', 'parent', 'adult_student'] },
  { key: 'results', label: 'Results', to: '/results', roles: ['proprietor', ...LEADERSHIP, 'teacher', 'parent', 'adult_student'] },
  { key: 'announcements', label: 'Announcements', to: '/announcements', roles: [...STAFF_ROLES, 'parent', 'adult_student'] },
  { key: 'messages', label: 'Messages', to: '/messages', roles: ['proprietor', ...LEADERSHIP, 'counsellor', 'teacher', 'parent'] },
  { key: 'calendar', label: 'Academic calendar', to: '/calendar', roles: [...STAFF_ROLES, 'parent', 'adult_student'] },
  { key: 'leave', label: 'My leave', to: '/leave', roles: [...DEPUTIES, 'counsellor', 'teacher', 'bursar'] },
  { key: 'assistant', label: 'Assistant', to: '/assistant', roles: ['proprietor', ...LEADERSHIP, 'teacher', 'bursar', 'parent'] },
  { key: 'account', label: 'My account', to: '/account', roles: STAFF_ROLES },
  { key: 'guide', label: 'Guide', to: '/guide', roles: [...STAFF_ROLES, 'parent', 'adult_student'] },
  { key: 'support', label: 'Support', to: '/support', roles: STAFF_ROLES },
  { key: 'accounting', label: 'Accounting', to: '/accounting', roles: ['proprietor', 'bursar'] },
  { key: 'improvement', label: 'Improvement', to: '/improvement', roles: ['proprietor', ...HEADS] },
  { key: 'subscription', label: 'Subscription', to: '/subscription', roles: ['proprietor'] },
  { key: 'settings', label: 'School settings', to: '/settings', roles: ['proprietor'] },
  { key: 'exams', label: 'Exams & ExamPrep', to: '/exams', roles: ['proprietor', ...LEADERSHIP, 'teacher', 'parent', 'adult_student'] },
  { key: 'opportunities', label: 'Opportunities', to: '/opportunities', roles: ['proprietor', ...HEADS, 'teacher', 'parent', 'adult_student'] },
];

export const navFor = (role: Role): NavItem[] => NAV.filter((navItem) => navItem.roles.includes(role));

export const homeFor = (role: Role): string =>
  role === 'parent' ? '/children' : role === 'teacher' ? '/my-class' : role === 'adult_student' ? '/me' : role === 'counsellor' ? '/development' : '/overview';

// Teaching assignments: one teacher can teach many classes and subjects ---------------------------

/** Every class the teacher teaches (as class teacher or subject teacher). */
export const teacherClassIds = (persona: Persona): string[] => [...new Set((persona.teaches ?? []).map((teachingAssignment) => teachingAssignment.classGroupId))];

/** Classes where the teacher is the class (form) teacher: they take the daily register. */
export const formClassIds = (persona: Persona): string[] => (persona.teaches ?? []).filter((teachingAssignment) => teachingAssignment.kind === 'class_teacher').map((teachingAssignment) => teachingAssignment.classGroupId);

/** Subjects this teacher teaches in a class. */
export const subjectsTaught = (persona: Persona, classGroupId: string): string[] =>
  (persona.teaches ?? []).filter((teachingAssignment) => teachingAssignment.classGroupId === classGroupId && teachingAssignment.subject).map((teachingAssignment) => teachingAssignment.subject!);
