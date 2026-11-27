// Front-end domain model. When the backend milestones land, these move into @nurtura/contracts
// as Zod schemas and the demo API is replaced by the HTTP client behind the same NurturaApi interface.

// Fixed roles for now; the backend will supply school-defined roles and permissions later.
export type Role =
  | 'proprietor'
  | 'principal'
  | 'head_mistress'
  | 'vice_principal_admin'
  | 'vice_principal_academic'
  | 'assistant_head_mistress'
  | 'counsellor'
  | 'teacher'
  | 'bursar'
  | 'parent'
  | 'adult_student';

export interface Persona {
  id: string;
  role: Role;
  fullName: string;
  title: string;
  /** null = whole school */
  campusId: string | null;
  /** Teachers: every class and subject they teach. One teacher can teach several classes. */
  teaches?: TeachingAssignment[];
  guardianId?: string;
  staffId?: string;
  /** Adult students (18+, account activated): their own student record. */
  studentId?: string;
  /** Duties from the staff record, e.g. exam officer. */
  duties?: StaffDuty[];
}

/**
 * Who teaches what (blueprint: academic.teacher_assignment). `subject: null` with kind 'class_teacher' is the
 * form-teacher role (takes the daily register); a class teacher in nursery/primary usually also teaches its subjects.
 */
export interface TeachingAssignment {
  staffId: string;
  classGroupId: string;
  kind: 'class_teacher' | 'subject_teacher';
  subject: string | null;
}

export interface AssessmentComponent {
  key: 'ca1' | 'ca2' | 'exam';
  label: string;
  max: number;
}

export interface GradeBand {
  min: number;
  grade: string;
  remark: string;
}

/** School-configurable assessment (defaults: two CAs of 20 and an exam of 60; A–F bands). */
export interface AssessmentSetup {
  components: AssessmentComponent[];
  bands: GradeBand[];
  /** When the current term's examinations run; exam scores are entered after this starts. */
  examWindow: DateRange;
}

export interface School {
  id: string;
  name: string;
  shortCode: string;
  /** Display label of the term in progress (or the term just ended during holidays), derived from `session`. */
  currentTerm: string;
  session: AcademicSession;
  assessment: AssessmentSetup;
  communicationHours: CommunicationHours;
  /** When the roll is called and when a pupil counts as late, per campus, with optional per-section times. */
  attendanceTimes: AttendanceTimes[];
  campuses: Campus[];
}

export interface AttendanceTimes {
  campusId: string;
  /** 'all' = the campus default; a section row overrides it (e.g. nursery starts later). */
  section: SectionName | 'all';
  /** 24-hour "HH:MM". */
  rollCallAt: string;
  lateAfter: string;
}

export type TermName = 'First Term' | 'Second Term' | 'Third Term';

export interface DateRange {
  startsOn: string;
  endsOn: string;
}

/** Nigerian schools: one session per year (September to July) with three terms; promotion after Third Term. */
export interface Term extends DateRange {
  sequence: 1 | 2 | 3;
  name: TermName;
  midTermBreak: DateRange;
}

export interface AcademicSession extends DateRange {
  name: string;
  terms: [Term, Term, Term];
  /** When the next session (and the promoted classes) begins. */
  nextSessionStartsOn: string;
}

export interface Campus {
  id: string;
  code: string;
  name: string;
}

export type SectionName = 'Creche' | 'Nursery' | 'Primary' | 'Junior Secondary' | 'Senior Secondary';
export type SeniorStream = 'Science' | 'Arts' | 'Commercial';

export interface ClassGroup {
  id: string;
  campusId: string;
  section: SectionName;
  level: string;
  arm: string;
  /** Senior secondary only: the class's department, which sets its elective subjects. */
  stream?: SeniorStream;
  displayName: string;
  classTeacherId: string;
  /** Subjects offered in this class this session. */
  subjects: string[];
}

export type StaffRole = 'Proprietor' | 'Principal' | 'Head Mistress' | 'Vice Principal (Admin)' | 'Vice Principal (Academics)' | 'Assistant Head Mistress' | 'Counsellor' | 'Teacher' | 'Bursar' | 'Administrator' | 'Non-teaching';

export interface Staff {
  id: string;
  fullName: string;
  /** Display title, e.g. "Class teacher, Nursery 1A – Sunshine". */
  title: string;
  role: StaffRole;
  campusId: string;
  phone: string;
  email: string | null;
  employmentStatus: 'active' | 'on_leave' | 'ended';
  startedOn: string;
  /** Whether they have a Nurtura login (non-teaching staff often don't; they still count as staff). */
  hasLogin: boolean;
  /** Other campuses they also work at (their home campus stays `campusId`). */
  alsoAt?: string[];
  /** Extra responsibilities a head grants on top of the sign-in role. */
  duties?: StaffDuty[];
}

/** Exam officer: schedules exams and sets their passwords (alongside heads and the VP academics). */
export type StaffDuty = 'exam_officer';

export type StaffAttendanceStatus = 'present' | 'late' | 'absent' | 'on_leave';

export interface StaffAttendance {
  staffId: string;
  date: string;
  status: StaffAttendanceStatus;
  signedInAt?: string;
  recordedBy: string;
}

export type LeaveType = 'annual' | 'sick' | 'maternity' | 'paternity' | 'compassionate' | 'study' | 'other';

export interface LeaveRequest {
  id: string;
  staffId: string;
  type: LeaveType;
  startsOn: string;
  endsOn: string;
  reason: string;
  coverStaffId?: string;
  status: 'pending' | 'approved' | 'declined' | 'cancelled';
  requestedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface Student {
  id: string;
  nurturaId: string;
  admissionNo: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  dateOfBirth: string;
  sex: 'F' | 'M';
  /** Optional and sensitive (NDPA 2023): collected only if the family chooses, shown only to school leadership. */
  religion?: string;
  denomination?: string;
  campusId: string;
  /** For students who have left, their last class. */
  classGroupId: string;
  status: 'active' | 'graduated' | 'withdrawn' | 'transferred_out';
  leftOn?: string;
  /** Staff attestation of how the date of birth was verified; required before an adult account can be activated. */
  dobVerified?: { method: string; by: string; at: string } | null;
  /** Moves between campuses of the same school: one student record throughout. */
  campusHistory?: { from: string; to: string; fromClass: string; toClass: string; on: string; reason: string; by: string }[];
}

export interface Guardian {
  id: string;
  fullName: string;
  relationship: 'Mother' | 'Father' | 'Guardian';
  phone: string;
  email: string | null;
  hasApp: boolean;
  studentIds: string[];
}

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused';

export interface AttendanceEntry {
  id: string;
  studentId: string;
  classGroupId: string;
  date: string;
  status: AttendanceStatus;
  note?: string;
  recordedBy: string;
  recordedAt: string;
}

export interface AttendanceCorrection {
  id: string;
  entryId: string;
  previous: AttendanceStatus;
  next: AttendanceStatus;
  reason: string;
  correctedBy: string;
  correctedAt: string;
}

export interface AttendanceSession {
  classGroupId: string;
  date: string;
  status: 'submitted';
  submittedBy: string;
  submittedAt: string;
}

export type Channel = 'in_app' | 'push' | 'whatsapp' | 'sms' | 'email';
export type DeliveryStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'undeliverable';

export interface Delivery {
  guardianId: string;
  channel: Channel;
  status: DeliveryStatus;
  updatedAt: string;
}

export type SubmissionStatus = 'pending' | 'submitted' | 'late' | 'excused' | 'not_submitted';

export interface AssignmentRecipient {
  studentId: string;
  deliveries: Delivery[];
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  submission: SubmissionStatus;
}

export interface Assignment {
  id: string;
  classGroupId: string;
  subject: string;
  authorId: string;
  title: string;
  instructions: string;
  materials: string;
  issuedOn: string;
  dueOn: string;
  status: 'draft' | 'published';
  publishedAt: string | null;
  recipients: AssignmentRecipient[];
}

export interface NewAssignment {
  classGroupId: string;
  subject: string;
  title: string;
  instructions: string;
  materials: string;
  dueOn: string;
}

/** Ledger lines in kobo: positive = amount owed (charge), negative = credit (payment, discount). */
export interface LedgerEntry {
  id: string;
  studentId: string;
  date: string;
  kind: 'invoice' | 'discount' | 'payment' | 'reversal';
  description: string;
  amountKobo: number;
  receiptNo?: string;
  /** The term this line is billed for or paid toward, e.g. "First Term 2026/2027". Older lines fall back to their date. */
  term?: string;
}

export type EvidenceStatus = 'submitted' | 'confirmed' | 'rejected' | 'clarification_requested';

export interface PaymentEvidence {
  id: string;
  studentId: string;
  guardianId: string;
  amountKobo: number;
  paidOn: string;
  bankReference: string;
  payerName: string;
  status: EvidenceStatus;
  submittedAt: string;
  reviewedBy?: string;
  reviewNote?: string;
  receiptNo?: string;
}

export interface BankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
}

// Communication (M6) ---------------------------------------------------------------------------

export type AnnouncementCategory = 'general' | 'resumption' | 'pta' | 'exams' | 'event' | 'fees' | 'emergency';

export type Audience =
  | { type: 'school' }
  | { type: 'campus'; campusId: string }
  | { type: 'class'; classGroupId: string }
  | { type: 'staff'; campusId: string | null };

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  audience: Audience;
  authorId: string;
  publishedAt: string;
  /** Simulated delivery outcome for the demo; real figures come from provider reports. */
  reached: number;
}

export interface NewAnnouncement {
  title: string;
  body: string;
  category: AnnouncementCategory;
  audience: Audience;
}

export interface Message {
  id: string;
  authorType: 'guardian' | 'staff';
  authorId: string;
  body: string;
  sentAt: string;
  /** When the other side first opened it (read indicator). */
  readAt?: string | null;
  /** A parent's message sent outside communication hours: staff see it when hours next open. */
  outsideHours?: boolean;
}

/** Days are 1 = Monday … 7 = Sunday; times are Lagos time, "HH:MM". */
export interface CommunicationHours {
  startsAt: string;
  endsAt: string;
  days: number[];
}

export interface Escalation {
  toStaffId: string;
  byType: 'guardian' | 'staff';
  byId: string;
  reason: string;
  at: string;
}

/** Adults only: a guardian and the school about one named child. Students are never participants. */
export interface Conversation {
  id: string;
  studentId: string;
  guardianId: string;
  /** A staff member, or the school office of the child's campus. */
  to: { kind: 'staff'; staffId: string } | { kind: 'office' };
  subject: string;
  /** Resolved by staff; a new parent message reopens it. */
  status: 'open' | 'resolved';
  /** Staff member responsible for replying. Office messages start unowned until someone takes them. */
  ownerId?: string | null;
  escalation?: Escalation;
  reported: boolean;
  messages: Message[];
}

/** A parent asks to meet a teacher about their child, offering times; the teacher confirms one or declines. */
export interface MeetingRequest {
  id: string;
  studentId: string;
  guardianId: string;
  staffId: string;
  reason: string;
  mode: 'in_person' | 'phone';
  slots: { date: string; time: string }[];
  status: 'requested' | 'confirmed' | 'declined' | 'cancelled';
  confirmedSlot?: { date: string; time: string };
  responseNote?: string;
  createdAt: string;
  respondedAt?: string;
}

// Results (M7) ---------------------------------------------------------------------------------

export interface ScoreRow {
  studentId: string;
  classGroupId: string;
  subject: string;
  ca1: number | null;
  ca2: number | null;
  exam: number | null;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface ReportCardLine {
  subject: string;
  ca1: number;
  ca2: number;
  exam: number;
  total: number;
  grade: string;
  remark: string;
}

/** A published report card is a frozen snapshot: later changes to classes or scores never rewrite it. */
export interface ReportCard {
  id: string;
  studentId: string;
  session: string;
  term: TermName;
  className: string;
  lines: ReportCardLine[];
  average: number;
  attendance: { present: number; schoolDays: number };
  classTeacherComment: string;
  principalComment: string;
  outcome: string;
  nextTermBegins: string;
  publishedAt: string;
}

// Adult-student accounts (M9) -----------------------------------------------------------------------

export type DeliveryMethod = 'in_person' | 'guardian' | 'student_contact';

export interface Activation {
  id: string;
  deliveryMethod: DeliveryMethod;
  contact?: string;
  batchId?: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  revealedAt?: string;
  revealedBy?: string;
  redeemedAt?: string;
  revokedAt?: string;
  failedAttempts: number;
  /** Demo only. Production stores a hash and shows the code exactly once. */
  codeForDemo: string;
}

/** Exists only once school management starts activation for an 18+ student (never before 18). */
export interface StudentAccount {
  studentId: string;
  loginId: string;
  status: 'pending_activation' | 'active' | 'suspended';
  activatedAt?: string;
  contact?: string;
  activations: Activation[];
}

// Support (M10) -------------------------------------------------------------------------------------

export type TicketStatus = 'new' | 'in_progress' | 'waiting_on_school' | 'resolved';

export interface TicketMessage {
  id: string;
  from: 'school' | 'nurtura';
  authorName: string;
  body: string;
  at: string;
}

/** Nurtura support asks the school before looking at school data; access is time-limited and audited. */
export interface AccessRequest {
  reason: string;
  scope: string;
  hours: number;
  status: 'pending' | 'approved' | 'declined';
  decidedBy?: string;
  expiresAt?: string;
}

export interface SupportTicket {
  id: string;
  reference: string;
  category: 'technical' | 'data' | 'training' | 'feature' | 'billing' | 'security';
  severity: 'low' | 'normal' | 'high' | 'urgent';
  title: string;
  status: TicketStatus;
  createdBy: string;
  createdAt: string;
  messages: TicketMessage[];
  accessRequest?: AccessRequest;
}

// Subscription (M10) ------------------------------------------------------------------------------------

export interface SubscriptionInvoice {
  id: string;
  number: string;
  term: string;
  amountKobo: number;
  issuedOn: string;
  /** Payment due date (the first day of the term it covers). */
  dueOn?: string;
  status: 'paid' | 'due';
  paidOn?: string;
  /** Payment partner reference (simulated in the demo). */
  paymentRef?: string;
}

export interface Subscription {
  planName: string;
  /** Illustrative prices (PRD §4.16): per enrolled student and per staff member, per term. */
  perStudentKobo: number;
  perStaffKobo: number;
  /** Fair-use SMS units included per enrolled student per term. Critical messages are never blocked. */
  smsUnitsPerStudent: number;
  status: 'trial' | 'active' | 'grace' | 'restricted';
  renewsOn: string;
  snapshotDate: string;
  invoices: SubscriptionInvoice[];
  usageThisTerm: { sms: number; whatsapp: number; email: number; push: number };
  /** Charge the saved payment method automatically on the due date. */
  autoRenew: boolean;
  savedMethod: { label: string } | null;
}

// Timetable (M12) ----------------------------------------------------------------------------------

/** One lesson in a class's week. `day` 1 = Monday; `period` 1–8 (see domain/timetable SCHOOL_DAY). */
export interface TimetableSlot {
  classGroupId: string;
  day: number;
  period: number;
  subject: string;
  staffId: string | null;
}

// Admissions (M12) ---------------------------------------------------------------------------------

export type ApplicationStatus = 'applied' | 'assessment' | 'offered' | 'accepted' | 'enrolled' | 'declined' | 'withdrawn';

export interface AdmissionApplication {
  id: string;
  /** Shown to the family, e.g. APP-2026-0014. */
  reference: string;
  campusId: string;
  levelSought: string;
  stream?: SeniorStream;
  child: { firstName: string; middleName?: string; lastName: string; dateOfBirth: string; sex: 'F' | 'M'; religion?: string; denomination?: string };
  guardian: { fullName: string; relationship: Guardian['relationship']; phone: string; email: string | null };
  previousSchool: string | null;
  notes: string | null;
  status: ApplicationStatus;
  /** Entrance assessment or interview. */
  assessment?: { date: string; time: string; score?: number | null; remark?: string };
  decisionNote?: string;
  enrolledStudentId?: string;
  history: { at: string; status: ApplicationStatus; by: string; note?: string }[];
  createdAt: string;
}

// Lesson plans (M12) -------------------------------------------------------------------------------

export interface LessonPlan {
  id: string;
  staffId: string;
  classGroupId: string;
  subject: string;
  /** Monday of the teaching week. */
  weekStarting: string;
  topic: string;
  objectives: string;
  activities: string;
  resources: string;
  evaluation: string;
  status: 'draft' | 'submitted' | 'approved' | 'returned';
  submittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  updatedAt: string;
}

// Student development (M13) --------------------------------------------------------------------------

export interface ObservationVersion {
  at: string;
  by: string;
  description: string;
  nextStep: string;
  visibility: 'staff' | 'parents';
}

/** A dated, revisable observation of a strength or need. Never a diagnosis or a prediction. */
export interface Observation {
  id: string;
  studentId: string;
  authorId: string;
  category: string;
  context: string;
  description: string;
  nextStep: string;
  /** 'staff' = school only; 'parents' = also shown to the child's parents. */
  visibility: 'staff' | 'parents';
  date: string;
  /** Earlier versions, oldest first. */
  revisions: ObservationVersion[];
  /** Withdrawn by a head after parents saw it: hidden from view but kept in the record. */
  withdrawn?: { by: string; at: string; reason: string };
}

export interface RecognitionCategory {
  id: string;
  name: string;
  description: string;
  /** 'rule' = suggested from published criteria; 'nomination' = staff nominate with a reason. Both need human approval. */
  kind: 'rule' | 'nomination';
  rule?: { attendanceMin?: number; averageMin?: number; improvementMin?: number };
  /** Default is private (the child and parents only); school-wide display is opt-in. */
  visibility: 'private' | 'school';
}

export interface Recognition {
  id: string;
  studentId: string;
  categoryId: string;
  term: string;
  status: 'suggested' | 'nominated' | 'awarded' | 'not_awarded';
  /** Why the child qualifies, in plain words (the criteria applied). */
  reason: string;
  proposedBy: string;
  decidedBy?: string;
  note?: string;
}

export interface PortfolioItem {
  id: string;
  studentId: string;
  kind: 'project' | 'certificate' | 'competition' | 'activity';
  title: string;
  description: string;
  date: string;
  verifiedBy: string;
  /** Sharing outside the school (e.g. with a new school or an opportunity organiser) needs a parent's consent. */
  consent: 'not_requested' | 'requested' | 'granted' | 'refused';
  consentBy?: string;
  consentAt?: string;
}

// Boarding (M14) ---------------------------------------------------------------------------------------

export interface BoardingHouse {
  id: string;
  campusId: string;
  name: string;
  /** Girls' or boys' house. */
  sex: 'F' | 'M';
  houseParentId: string;
  capacity: number;
  /** Boarders in this house. */
  studentIds: string[];
}

export type RollStatus = 'present' | 'absent' | 'on_exeat' | 'sick_bay';

/** A roll call reuses the attendance pattern: one entry per boarder, taken by a named adult. */
export interface BoardingRoll {
  id: string;
  houseId: string;
  date: string;
  slot: 'morning' | 'night';
  takenBy: string;
  takenAt: string;
  entries: { studentId: string; status: RollStatus }[];
}

/** Raised automatically when a boarder is absent at a roll call without an exeat. */
export interface MissingAlert {
  id: string;
  studentId: string;
  rollId: string;
  raisedAt: string;
  status: 'open' | 'found';
  /** Who has been told, in order. */
  notified: { who: string; at: string }[];
  resolvedNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface Exeat {
  id: string;
  studentId: string;
  guardianId: string;
  reason: string;
  leaveOn: string;
  returnOn: string;
  /** The adult who will collect the child: checked at the gate. */
  collector: { fullName: string; relationship: string; phone: string };
  status: 'requested' | 'approved' | 'declined' | 'out' | 'returned' | 'cancelled';
  decidedBy?: string;
  decisionNote?: string;
  departedAt?: string;
  departureCheckedBy?: string;
  returnedAt?: string;
  createdAt: string;
}

// CBT and ExamPrep (M15) ------------------------------------------------------------------------------

/** Objective: pick one of A–D (or A–E). Gap: fill each blank (___) in the stem. Theory: a written answer, marked by a teacher. */
export type ExamQuestionKind = 'objective' | 'gap' | 'theory';

export interface Question {
  id: string;
  kind: ExamQuestionKind;
  subject: string;
  /** e.g. "JSS 2", "SSS 3" */
  level: string;
  topic: string;
  /** Rich text (see domain/richText): **bold**, *italic*, ==highlight==, $equation$. Gap questions mark each blank with ___. */
  stem: string;
  /** A diagram or figure shown with the question (an image data URL in the demo). */
  image?: string;
  /** Objective only: four or five options (A–D or A–E), rich text. Empty for other kinds. */
  options: string[];
  /** Objective only: index of the correct option. Never sent to a candidate's screen. */
  answer?: number;
  /** Gap only: accepted answers for each blank, in order (any one of them is correct). Never sent to a candidate's screen. */
  gapAnswers?: string[][];
  /** Theory only: what the marker looks for. Never sent to a candidate's screen. */
  markingGuide?: string;
  /** Objective 1; gap one per blank; theory set by the author. */
  marks: number;
  explanation: string;
  authorId: string;
}

/** A candidate's answer: the chosen option (objective), one entry per blank (gap) or the written text (theory). */
export type AnswerValue = number | string[] | string;

export type ReviewDetail = 'score_only' | 'per_question_correctness' | 'correct_answers_and_explanations';

/** Teachers draft and submit; a head or the VP (academics) approves, which locks the paper, or returns it with a note. */
export type PaperStatus = 'draft' | 'submitted' | 'returned' | 'approved';

export interface ExamPaper {
  id: string;
  title: string;
  subject: string;
  classGroupId: string;
  kind: 'school_exam' | 'examprep';
  board?: 'WAEC' | 'NECO' | 'JAMB';
  questionIds: string[];
  durationMinutes: number;
  review: { enabled: boolean; durationMinutes: number; detail: ReviewDetail };
  shuffle: boolean;
  status: PaperStatus;
  authorId: string;
  approvedBy?: string;
  approvedAt?: string;
  /** Why an approver returned it. */
  returnNote?: string;
  /** School exams only: the assessment column the scores may be sent to after marking (never for ExamPrep). */
  countsTowards?: 'ca1' | 'ca2' | 'exam';
}

export interface ExamSitting {
  id: string;
  paperId: string;
  campusId: string;
  scheduledStart: string;
  /** Latest moment an invigilator may start a candidate. */
  entryClosesAt: string;
  /** Absolute end for everyone, whatever the extensions. */
  hardCloseAt: string;
  /** Actual close: hardCloseAt, or earlier when the invigilator closes after everyone has finished. */
  closedAt?: string;
  candidateIds: string[];
  /** Set by the scheduler; candidates type it at the desk with their name. Only invigilators and the scheduler see it. */
  password: string;
  scheduledBy?: string;
  resultsReleased: boolean;
  /** When the scores were sent to the paper's assessment column, and by whom. */
  sentToResults?: { at: string; by: string };
  /** 'local' = runs on the campus exam-hall server (M23), with the same timing and closure rules. */
  mode?: 'cloud' | 'local';
  /** Local sittings: when results reached the cloud. Results cannot be released before. */
  syncedAt?: string;
}

export type AttemptState = 'not_started' | 'in_progress' | 'submitted' | 'awaiting_review' | 'in_review' | 'closed';

export interface ExamAttempt {
  id: string;
  sittingId: string;
  studentId: string;
  state: AttemptState;
  deviceId?: string;
  startedAt?: string;
  startedBy?: string;
  extensionSeconds: number;
  extensionReason?: string;
  deadlineAt?: string;
  submittedAt?: string;
  autoSubmitted?: boolean;
  /** Question order for this candidate. */
  order: string[];
  answers: Record<string, AnswerValue>;
  /** Theory marks awarded by a teacher after the sitting closes, by question. */
  theoryMarks?: Record<string, number>;
  lateAnswers: number;
  reviewOpensAt?: string;
  reviewClosesAt?: string;
  closedAt?: string;
  closeReason?: 'review_expired' | 'no_review' | 'invigilator_ended' | 'voided';
}

export interface ExamDevice {
  id: string;
  label: string;
  campusId: string;
  /** Secret the desk holds once registered; the desk screen identifies itself with it. */
  token: string;
  /** Recent failed sign-ins at this desk (exam clock), to slow down password guessing. */
  failedSignIns?: string[];
  enrolledAt: string;
}

export interface ExamAuditEvent {
  at: string;
  sittingId: string;
  attemptId?: string;
  actor: string;
  action: string;
  detail?: string;
}

// Record transfers between Nurtura schools (M16) ---------------------------------------------------------

export interface NurturaSchool {
  code: string;
  name: string;
  city: string;
}

export interface RecordTransfer {
  id: string;
  direction: 'outgoing' | 'incoming';
  studentId?: string;
  otherSchool: NurturaSchool;
  /** What is shared beyond the basic profile. Portfolio items go only if the parent agreed for each. */
  include: { reportCards: boolean; attendance: boolean; development: boolean; portfolio: boolean };
  status: 'awaiting_consent' | 'consented' | 'refused' | 'sent' | 'cancelled' | 'received' | 'accepted' | 'declined';
  guardianId?: string;
  consentAt?: string;
  createdBy?: string;
  createdAt: string;
  sentAt?: string;
  /** Incoming only: what the sending school shared. */
  received?: { child: AdmissionApplication['child']; guardian: AdmissionApplication['guardian']; levelSought: string; summary: string[] };
}

export interface Passkey {
  id: string;
  staffId: string;
  label: string;
  createdAt: string;
  lastUsedAt?: string;
}

// Opportunity Network (M17) -----------------------------------------------------------------------------

export interface Organiser {
  id: string;
  name: string;
  kind: 'Government' | 'Non-profit' | 'Business' | 'University';
  verified: boolean;
  verifiedOn?: string;
  safeguardingContact: string;
}

export const OPPORTUNITY_CATEGORIES = [
  'Academic competition', 'Spelling and writing', 'STEM and coding', 'Culinary', 'Sports', 'Music', 'Arts and culture', 'Debate and public speaking', 'Entrepreneurship', 'Scholarship', 'Holiday programme',
] as const;
export type OpportunityCategory = (typeof OPPORTUNITY_CATEGORIES)[number];

export interface Opportunity {
  id: string;
  organiserId: string;
  title: string;
  category: OpportunityCategory;
  description: string;
  ageMin: number;
  ageMax: number;
  levels: string[];
  geography: { scope: 'national' | 'state' | 'lga'; state?: string; lga?: string };
  deadline: string;
  eventDate: string;
  venue: string;
  /** Costs are always disclosed. */
  cost: string;
  consentRequired: boolean;
  documents: string[];
  status: 'published' | 'under_review';
  reports: { by: string; reason: string; at: string }[];
}

export interface Nomination {
  id: string;
  opportunityId: string;
  studentId: string;
  nominatedBy: string;
  reason: string;
  /**
   * suggested: a teacher proposed the child; the head decides. awaiting_consent / ready: the head approved and
   * the parent was asked. submitted: the school registered the child with the organiser. declined: the head did
   * not take the suggestion forward (parents never see suggested or declined ones).
   */
  status: 'suggested' | 'declined' | 'awaiting_consent' | 'ready' | 'submitted' | 'withdrawn' | 'consent_refused';
  decidedBy?: string;
  decisionNote?: string;
  consentBy?: string;
  consentAt?: string;
  submittedAt?: string;
  outcome?: { result: 'participated' | 'finalist' | 'winner' | 'not_selected'; note: string; addedToPortfolio: boolean };
}

/**
 * A campus's interest in an opportunity. The proprietor or a head marks interest; the head shares it with the
 * teachers who should discuss it; those teachers suggest students; the head approves and the parent is asked.
 * The school registers with the organiser itself.
 */
export interface OpportunityInterest {
  id: string;
  opportunityId: string;
  campusId: string;
  markedBy: string;
  markedAt: string;
  sharedWith: string[];
  sharedBy?: string;
  sharedAt?: string;
  /** What the head asked the teachers to consider. */
  brief?: string;
  discussion: { by: string; at: string; text: string }[];
}

// Analytics and early warning (M18) -----------------------------------------------------------------------

export interface WarningNote {
  studentId: string;
  note: string;
  by: string;
  at: string;
}

// School assistant (M19) ---------------------------------------------------------------------------------

export interface AssistantAuditEntry {
  at: string;
  personaId: string;
  question: string;
  tool: string | null;
  outcome: 'answered' | 'refused' | 'not_permitted' | 'awaiting_confirmation' | 'confirmed' | 'cancelled' | 'budget_exceeded' | 'unknown';
}

// Library and inventory (M20) ---------------------------------------------------------------------------

export interface Book {
  id: string;
  campusId: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  copies: number;
}

export interface Loan {
  id: string;
  bookId: string;
  borrower: { kind: 'student' | 'staff'; id: string };
  issuedOn: string;
  dueOn: string;
  returnedOn?: string;
  issuedBy: string;
}

export interface InventoryItem {
  id: string;
  campusId: string;
  name: string;
  category: 'Stationery' | 'Science lab' | 'ICT' | 'Sports' | 'Cleaning' | 'Kitchen';
  unit: string;
  quantity: number;
  reorderLevel: number;
}

export interface StockMovement {
  id: string;
  itemId: string;
  kind: 'in' | 'out';
  quantity: number;
  note: string;
  by: string;
  at: string;
}

// Transport (M21) -------------------------------------------------------------------------------------

export interface BusRoute {
  id: string;
  campusId: string;
  name: string;
  vehicle: string;
  driverId: string;
  capacity: number;
  stops: { name: string; pickupAt: string; dropAt: string }[];
}

export interface RouteRider {
  studentId: string;
  routeId: string;
  stop: string;
}

export type TripStatus = 'boarded' | 'not_boarded' | 'dropped_off';

export interface TripLog {
  id: string;
  routeId: string;
  date: string;
  leg: 'morning' | 'afternoon';
  entries: { studentId: string; status: TripStatus; at: string }[];
  recordedBy: string;
  /** Parents told (in the app or by SMS). */
  parentsNotified: number;
}

// Local-network CBT (M23) -------------------------------------------------------------------------------

export interface ExamHallServer {
  id: string;
  campusId: string;
  name: string;
  internet: 'online' | 'offline';
  lastSyncAt: string;
  /** Measured difference from the reference clock, in milliseconds. */
  clockOffsetMs: number;
}

// Improvement plans and regional cells (M24) ------------------------------------------------------------

export type PlanMeasure = 'attendance' | 'ca_average' | 'fees_collected';

export interface ImprovementPlan {
  id: string;
  title: string;
  period: string;
  goals: {
    id: string;
    area: string;
    measure: PlanMeasure;
    baseline: number;
    target: number;
    actions: { id: string; text: string; owner: string; due: string; done: boolean }[];
  }[];
}

/** A group of nearby Nurtura schools sharing anonymised medians, by choice. */
export interface RegionalCell {
  id: string;
  name: string;
  schools: number;
  optedIn: boolean;
  medians: Record<PlanMeasure, number>;
}
