import { DEMO_TODAY } from '../domain/dates';
import { validateCorrection, validateTimes } from '../domain/attendance';
import { audienceIncludes, type Reach, reachOf } from '../domain/audience';
import { ageOn } from '../domain/dates';
import { createDemoState, DEVELOPMENT_LEVY, type DemoState, FEES } from './seed';
import { canMove, isOpen, type NewApplication, normalisePhone, RELIGIONS, STATUS_LABEL } from '../domain/admissions';
import { clashFor, combinedClasses, generateTimetable, teacherFor, type TimetableRules, validateRules } from '../domain/timetable';
import { attendanceRate, caAverage, checkRule, OBSERVATION_CATEGORIES, wasShared } from '../domain/development';
import { missingFrom } from '../domain/boarding';
import { acceptsAnswer, advance, answerFits, autoMarks, awaitingMarking, blankCount, deadlineFor, localReadiness, matchCandidates, MAX_FAILED_SIGN_INS, maxMarks, PASSWORD_PATTERN, samePassword, scoreOf, shuffled, SIGN_IN_WINDOW_MS, sittingClosed, topicBreakdown } from '../domain/cbt';
import { eligibility, reaches, sharedWithOrganiser } from '../domain/opportunities';
import { indicatorsFor, levelOf } from '../domain/analytics';
import { type AnalyticsQuestion, QUESTION_LABEL, QUESTION_NEEDS, runQuestion } from '../domain/query';
import { DAILY_BUDGET, findClassIn, parseQuestion } from '../domain/assistant';
import { journalFor, matchStatement, MIN_CELL_SIZE, parseStatement } from '../domain/accounting';
import { available, dueFrom, isActive, isOverdue as isLoanOverdue, MAX_STUDENT_LOANS } from '../domain/library';
import { type Action, can, ROLE_OF_STAFF } from '../domain/access';
import { formatNaira, termToPay } from '../domain/money';
import type { CardScan } from '../domain/idcard';
import { balanceOf } from '../domain/money';
import { sectionOfLevel, subjectsFor } from '../domain/curriculum';
import { classLabel, isSchoolDay } from '../domain/calendar';
import { awaitingSchool, firstResponseMinutes, handlers, validateHours, withinHours } from '../domain/communication';
import type {
  AcademicSession,
  AttendanceTimes,
  LeaveRequest,
  StaffAttendance,
  StaffAttendanceStatus,
  Activation,
  AssessmentComponent,
  DeliveryMethod,
  GradeBand,
  StudentAccount,
  Subscription,
  SupportTicket,
  Announcement,
  Assignment,
  Audience,
  Conversation,
  NewAnnouncement,
  ReportCard,
  OpportunityInterest,
  ScoreRow,
  TeachingAssignment,
  AttendanceCorrection,
  AttendanceEntry,
  AttendanceSession,
  AttendanceStatus,
  BankDetails,
  ClassGroup,
  SeniorStream,
  CommunicationHours,
  MeetingRequest,
  AdmissionApplication,
  ApplicationStatus,
  Observation,
  PortfolioItem,
  BoardingRoll,
  Exeat,
  AnswerValue,
  ExamAttempt,
  ExamDevice,
  ExamPaper,
  ExamSitting,
  Question,
  StaffDuty,
  RecordTransfer,
  Nomination,
  AssistantAuditEntry,
  TimetableSlot,
  Book,
  Loan,
  TripLog,
  TripStatus,
  PlanMeasure,
  LessonPlan,
  Delivery,
  Guardian,
  LedgerEntry,
  NewAssignment,
  PaymentEvidence,
  Persona,
  School,
  Staff,
  Student,
} from './types';

export class ApiError extends Error {}

/** A new or edited question: marks are set by the kind (objective 1, gap one per blank) except for theory. */
export type QuestionInput = Omit<Question, 'id' | 'authorId' | 'marks'> & { marks?: number };
/** What an author sets on a paper; status and approval are handled separately. */
export type PaperInput = Pick<ExamPaper, 'title' | 'subject' | 'classGroupId' | 'kind' | 'board' | 'questionIds' | 'durationMinutes' | 'review' | 'shuffle' | 'countsTowards'>;

export interface StudentFilter {
  campusId?: string | null;
  classGroupId?: string | null;
  /** Restrict to these classes (e.g. a teacher's classes). */
  classGroupIds?: string[];
  searchText?: string;
  /** Include students who have graduated, withdrawn or transferred. Default: active only. */
  includeLeft?: boolean;
}

export interface Workload {
  staffId: string;
  classes: string[];
  formClasses: string[];
  subjectSlots: number;
  pupils: number;
  /** Continuous-assessment score entries still empty for their classes and subjects. */
  outstandingScores: number;
}

export interface ResultsProgress {
  classGroupId: string;
  subject: string;
  students: number;
  ca1: number;
  ca2: number;
  exam: number;
  teacherId: string;
}

export interface Register {
  classGroup: ClassGroup;
  date: string;
  session: AttendanceSession | null;
  students: Student[];
  entries: AttendanceEntry[];
  corrections: AttendanceCorrection[];
}

/**
 * Everything the school web app needs from the backend. The demo implementation below runs in memory;
 * the HTTP implementation will call the REST API in blueprint doc 06 with the same signatures.
 */
export interface NurturaApi {
  personas(): Promise<Persona[]>;
  school(): Promise<School>;
  bankDetails(): Promise<BankDetails>;
  staff(): Promise<Staff[]>;
  classGroups(campusId?: string | null): Promise<ClassGroup[]>;
  students(filter: StudentFilter): Promise<Student[]>;
  student(id: string): Promise<Student>;
  guardians(studentId: string): Promise<Guardian[]>;
  guardian(id: string): Promise<Guardian>;
  attendance(filter: { campusId?: string | null; studentId?: string; from?: string }): Promise<AttendanceEntry[]>;
  sessions(date: string): Promise<AttendanceSession[]>;
  register(classGroupId: string, date: string): Promise<Register>;
  submitRegister(classGroupId: string, date: string, marks: Record<string, AttendanceStatus>, actorId: string): Promise<void>;
  correctEntry(entryId: string, next: AttendanceStatus, reason: string, actorId: string): Promise<void>;
  assignments(filter: { classGroupIds?: string[]; studentIds?: string[]; campusId?: string | null }): Promise<Assignment[]>;
  assignment(id: string): Promise<Assignment>;
  publishAssignment(input: NewAssignment, authorId: string): Promise<Assignment>;
  acknowledgeAssignment(assignmentId: string, studentId: string, guardianId: string): Promise<void>;
  recordSubmission(assignmentId: string, studentId: string, submission: Assignment['recipients'][number]['submission']): Promise<void>;
  ledger(studentId: string): Promise<LedgerEntry[]>;
  allLedger(): Promise<LedgerEntry[]>;
  evidence(filter: { status?: PaymentEvidence['status']; studentId?: string }): Promise<PaymentEvidence[]>;
  submitEvidence(input: Omit<PaymentEvidence, 'id' | 'status' | 'submittedAt'>): Promise<void>;
  confirmEvidence(id: string, actorId: string): Promise<string>;
  rejectEvidence(id: string, note: string, actorId: string, status: 'rejected' | 'clarification_requested'): Promise<void>;
  announcements(filter: { guardianId?: string; studentId?: string; staffView?: { campusId: string | null; classGroupIds?: string[] } }): Promise<Announcement[]>;
  audienceReach(audience: Audience): Promise<Reach & { staff: number }>;
  publishAnnouncement(input: NewAnnouncement, authorId: string): Promise<Announcement>;
  conversations(filter: { guardianId?: string; staffId?: string; officeCampusId?: string | null }): Promise<Conversation[]>;
  sendMessage(conversationId: string, author: { type: 'guardian' | 'staff'; id: string }, body: string): Promise<void>;
  startConversation(input: { studentId: string; guardianId: string; to: Conversation['to']; subject: string; body: string }): Promise<Conversation>;
  reportConversation(conversationId: string): Promise<void>;
  scores(classGroupId: string, subject: string): Promise<ScoreRow[]>;
  saveScores(classGroupId: string, subject: string, rows: Array<Pick<ScoreRow, 'studentId' | 'ca1' | 'ca2' | 'exam'>>, actorId: string): Promise<void>;
  resultsProgress(campusId: string | null): Promise<ResultsProgress[]>;
  teaching(): Promise<TeachingAssignment[]>;
  reportCards(studentId: string): Promise<ReportCard[]>;
}

type Listener = () => void;

/** In-memory demo backend. Nothing leaves the browser; "Reset demo" restores the seed. */
export class DemoApi implements NurturaApi {
  private state: DemoState = createDemoState();
  private listeners = new Set<Listener>();
  private counter = 0;
  // The exam clock: the server's time in a real deployment. In the demo it starts at 10:05 on the demo date,
  // runs in real time, and can be advanced from the invigilator console (clearly labelled demo-only).
  private examClockStartedAt = Date.now();
  private examClockOffsetMs = 0;
  private examNow = () => Date.parse(`${DEMO_TODAY}T10:05:00+01:00`) + (Date.now() - this.examClockStartedAt) + this.examClockOffsetMs;

  constructor(private readonly latencyMs = 120) {}

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  reset(): void {
    this.state = createDemoState();
    this.examClockStartedAt = Date.now();
    this.examClockOffsetMs = 0;
    this.emit();
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }

  private nextId(prefix: string): string {
    this.counter += 1;
    return `${prefix}-new-${this.counter}`;
  }

  private async respond<Value>(value: () => Value): Promise<Value> {
    await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    return structuredClone(value());
  }

  /**
   * Who a staff member acts as: their demo persona, else one derived from their staff record (staff with a
   * login but no demo persona, e.g. the Ikeja principal). Staff without a login, or who have left, act as nobody.
   */
  private personaOfStaff(staffId: string): Persona | undefined {
    const demo = this.state.personas.find((persona) => persona.staffId === staffId);
    // Teaching changes in settings take effect at once, so read assignments from current data.
    const duties = this.state.staff.find((candidate) => candidate.id === staffId)?.duties ?? [];
    if (demo) return { ...demo, duties, teaches: this.state.teaching.filter((teachingAssignment) => teachingAssignment.staffId === staffId) };
    const staffMember = this.state.staff.find((candidate) => candidate.id === staffId);
    const role = staffMember && staffMember.hasLogin && staffMember.employmentStatus !== 'ended' ? ROLE_OF_STAFF[staffMember.role] : null;
    if (!staffMember || !role) return undefined;
    return { id: `staff-${staffMember.id}`, role, fullName: staffMember.fullName, title: staffMember.title, campusId: role === 'proprietor' ? null : staffMember.campusId, staffId: staffMember.id, duties, teaches: this.state.teaching.filter((teachingAssignment) => teachingAssignment.staffId === staffMember.id) };
  }

  private staffMay(staffId: string, action: Action): boolean {
    const persona = this.personaOfStaff(staffId);
    return !!persona && can(persona, action);
  }

  private activeIn(classGroupId: string): Student[] {
    return this.state.students.filter((student) => student.classGroupId === classGroupId && student.status === 'active');
  }

  private findStudent(id: string): Student {
    const student = this.state.students.find((candidate) => candidate.id === id);
    if (!student) throw new ApiError('Student not found');
    return student;
  }

  personas = () => this.respond(() => this.state.personas);
  /**
   * Demo deep links (`?as=teacher`) and session refresh: persona lookup by role or id, with teaching
   * assignments recomputed from current data so settings changes show up immediately.
   */
  demoPersona = (key: string): Persona | undefined => {
    const persona = this.state.personas.find((candidate) => candidate.id === key || candidate.role === key || candidate.id === `p-${key}`);
    if (!persona) return undefined;
    if (!persona.staffId) return persona;
    const duties = this.state.staff.find((staffMember) => staffMember.id === persona.staffId)?.duties ?? [];
    return persona.role === 'teacher' ? { ...persona, duties, teaches: this.state.teaching.filter((teachingAssignment) => teachingAssignment.staffId === persona.staffId) } : { ...persona, duties };
  };
  school = () => this.respond(() => this.state.school);
  bankDetails = () => this.respond(() => this.state.bank);
  staff = () => this.respond(() => this.state.staff);
  classGroups = (campusId?: string | null) =>
    this.respond(() => this.state.classGroups.filter((classGroup) => !campusId || classGroup.campusId === campusId));

  students = (studentFilter: StudentFilter) =>
    this.respond(() => {
      const searchText = studentFilter.searchText?.trim().toLowerCase();
      return this.state.students
        .filter((student) => (studentFilter.includeLeft || student.status === 'active') && (!studentFilter.campusId || student.campusId === studentFilter.campusId) && (!studentFilter.classGroupId || student.classGroupId === studentFilter.classGroupId))
        .filter((student) => !studentFilter.classGroupIds || studentFilter.classGroupIds.includes(student.classGroupId))
        .filter((student) => !searchText || `${student.firstName} ${student.lastName} ${student.nurturaId} ${student.admissionNo}`.toLowerCase().includes(searchText))
        .sort((first, second) => first.lastName.localeCompare(second.lastName) || first.firstName.localeCompare(second.firstName));
    });

  student = (id: string) => this.respond(() => this.findStudent(id));
  guardians = (studentId: string) => this.respond(() => this.state.guardians.filter((guardian) => guardian.studentIds.includes(studentId)));
  /** Admissions: whether this phone already belongs to a parent at the school (siblings are linked, not duplicated). */
  guardianNameByPhone = (phone: string) => this.respond(() => this.state.guardians.find((guardian) => guardian.phone === phone)?.fullName ?? null);
  guardian = (id: string) =>
    this.respond(() => {
      const guardian = this.state.guardians.find((candidate) => candidate.id === id);
      if (!guardian) throw new ApiError('Guardian not found');
      return guardian;
    });

  attendance = (filter: { campusId?: string | null; studentId?: string; from?: string }) =>
    this.respond(() => {
      const campusClasses = filter.campusId ? new Set(this.state.classGroups.filter((classGroup) => classGroup.campusId === filter.campusId).map((classGroup) => classGroup.id)) : null;
      return this.state.entries.filter(
        (entry) => (!campusClasses || campusClasses.has(entry.classGroupId)) && (!filter.studentId || entry.studentId === filter.studentId) && (!filter.from || entry.date >= filter.from),
      );
    });

  sessions = (date: string) => this.respond(() => this.state.sessions.filter((session) => session.date === date));

  register = (classGroupId: string, date: string) =>
    this.respond((): Register => {
      const classGroup = this.state.classGroups.find((candidate) => candidate.id === classGroupId);
      if (!classGroup) throw new ApiError('Class not found');
      const entries = this.state.entries.filter((entry) => entry.classGroupId === classGroupId && entry.date === date);
      const entryIds = new Set(entries.map((entry) => entry.id));
      return {
        classGroup,
        date,
        session: this.state.sessions.find((session) => session.classGroupId === classGroupId && session.date === date) ?? null,
        students: this.activeIn(classGroupId).sort((first, second) => first.firstName.localeCompare(second.firstName)),
        entries,
        corrections: this.state.corrections.filter((correction) => entryIds.has(correction.entryId)),
      };
    });

  submitRegister = async (classGroupId: string, date: string, marks: Record<string, AttendanceStatus>, actorId: string) => {
    await this.respond(() => {
      if (this.state.sessions.some((session) => session.classGroupId === classGroupId && session.date === date)) {
        throw new ApiError('This register was already submitted. Use a correction to change an entry.');
      }
      const students = this.activeIn(classGroupId);
      const missing = students.filter((student) => !marks[student.id]);
      if (missing.length) throw new ApiError(`${missing.length} student(s) not marked yet.`);
      const at = new Date().toISOString();
      this.state.sessions.push({ classGroupId, date, status: 'submitted', submittedBy: actorId, submittedAt: at });
      for (const student of students) {
        this.state.entries.push({ id: `att-${classGroupId}-${date}-${student.id}`, studentId: student.id, classGroupId, date, status: marks[student.id]!, recordedBy: actorId, recordedAt: at });
      }
    });
    this.emit();
  };

  correctEntry = async (entryId: string, next: AttendanceStatus, reason: string, actorId: string) => {
    await this.respond(() => {
      const entry = this.state.entries.find((candidate) => candidate.id === entryId);
      if (!entry) throw new ApiError('Entry not found');
      const problem = validateCorrection(entry.status, next, reason);
      if (problem) throw new ApiError(problem);
      this.state.corrections.push({ id: this.nextId('cor'), entryId, previous: entry.status, next, reason: reason.trim(), correctedBy: actorId, correctedAt: new Date().toISOString() });
      entry.status = next;
    });
    this.emit();
  };

  assignments = (filter: { classGroupIds?: string[]; studentIds?: string[]; campusId?: string | null }) =>
    this.respond(() => {
      const campusClasses = filter.campusId ? new Set(this.state.classGroups.filter((classGroup) => classGroup.campusId === filter.campusId).map((classGroup) => classGroup.id)) : null;
      return this.state.assignments
        .filter((assignment) => (!filter.classGroupIds || filter.classGroupIds.includes(assignment.classGroupId)) && (!campusClasses || campusClasses.has(assignment.classGroupId)))
        .filter((assignment) => !filter.studentIds || assignment.recipients.some((recipient) => filter.studentIds!.includes(recipient.studentId)))
        .sort((first, second) => (second.publishedAt ?? '').localeCompare(first.publishedAt ?? ''));
    });

  assignment = (id: string) =>
    this.respond(() => {
      const assignment = this.state.assignments.find((candidate) => candidate.id === id);
      if (!assignment) throw new ApiError('Assignment not found');
      return assignment;
    });

  publishAssignment = async (input: NewAssignment, authorId: string) => {
    const created = await this.respond(() => {
      const now = new Date().toISOString();
      const studentIds = this.activeIn(input.classGroupId).map((student) => student.id);
      const assignment: Assignment = {
        id: this.nextId('asg'),
        ...input,
        authorId,
        issuedOn: DEMO_TODAY,
        status: 'published',
        publishedAt: now,
        recipients: studentIds.map((studentId) => ({
          studentId,
          deliveries: this.state.guardians
            .filter((guardian) => guardian.studentIds.includes(studentId))
            .flatMap((guardian): Delivery[] => [
              { guardianId: guardian.id, channel: 'in_app', status: 'delivered', updatedAt: now },
              { guardianId: guardian.id, channel: guardian.hasApp ? 'push' : 'sms', status: 'queued', updatedAt: now },
            ]),
          acknowledgedAt: null,
          acknowledgedBy: null,
          submission: 'pending',
        })),
      };
      this.state.assignments.push(assignment);
      return assignment;
    });
    this.emit();
    this.simulateDelivery(created.id);
    return created;
  };

  /** Simulated provider callbacks (Simulated label, PRD §10.3): queued → sent → delivered/failed, with SMS fallback. */
  private simulateDelivery(assignmentId: string): void {
    const step = (mutate: (delivery: Delivery, index: number) => void) => {
      const assignment = this.state.assignments.find((candidate) => candidate.id === assignmentId);
      if (!assignment) return;
      let deliveryIndex = 0;
      for (const recipient of assignment.recipients) for (const delivery of recipient.deliveries) if (delivery.channel !== 'in_app') mutate(delivery, deliveryIndex++);
      this.emit();
    };
    setTimeout(() => step((delivery) => delivery.status === 'queued' && ((delivery.status = 'sent'), (delivery.updatedAt = new Date().toISOString()))), 1500);
    setTimeout(() => {
      const fallbacks: Array<[string, Delivery]> = [];
      step((delivery, index) => {
        if (delivery.status !== 'sent') return;
        // Deterministic outcomes: roughly 1 in 9 pushes and 1 in 12 SMS fail, so the demo shows honest failure states.
        const failed = delivery.channel === 'push' ? index % 9 === 4 : index % 12 === 7;
        delivery.status = failed ? 'failed' : 'delivered';
        delivery.updatedAt = new Date().toISOString();
        if (failed && delivery.channel === 'push') fallbacks.push([delivery.guardianId, delivery]);
      });
      const assignment = this.state.assignments.find((candidate) => candidate.id === assignmentId);
      for (const [guardianId] of fallbacks) {
        const recipient = assignment?.recipients.find((candidate) => candidate.deliveries.some((delivery) => delivery.guardianId === guardianId && delivery.channel === 'push'));
        recipient?.deliveries.push({ guardianId, channel: 'sms', status: 'sent', updatedAt: new Date().toISOString() });
      }
      this.emit();
      setTimeout(() => step((delivery) => delivery.channel === 'sms' && delivery.status === 'sent' && ((delivery.status = 'delivered'), (delivery.updatedAt = new Date().toISOString()))), 2500);
    }, 4000);
  }

  acknowledgeAssignment = async (assignmentId: string, studentId: string, guardianId: string) => {
    await this.respond(() => {
      const recipient = this.state.assignments.find((assignment) => assignment.id === assignmentId)?.recipients.find((candidate) => candidate.studentId === studentId);
      if (!recipient) throw new ApiError('Assignment not found for this child');
      if (!recipient.acknowledgedAt) Object.assign(recipient, { acknowledgedAt: new Date().toISOString(), acknowledgedBy: guardianId });
    });
    this.emit();
  };

  recordSubmission = async (assignmentId: string, studentId: string, submission: Assignment['recipients'][number]['submission']) => {
    await this.respond(() => {
      const recipient = this.state.assignments.find((assignment) => assignment.id === assignmentId)?.recipients.find((candidate) => candidate.studentId === studentId);
      if (!recipient) throw new ApiError('Recipient not found');
      recipient.submission = submission;
    });
    this.emit();
  };

  ledger = (studentId: string) => this.respond(() => this.state.ledger.filter((ledgerEntry) => ledgerEntry.studentId === studentId));
  allLedger = () => this.respond(() => this.state.ledger);

  evidence = (filter: { status?: PaymentEvidence['status']; studentId?: string }) =>
    this.respond(() =>
      this.state.evidence
        .filter((paymentEvidence) => (!filter.status || paymentEvidence.status === filter.status) && (!filter.studentId || paymentEvidence.studentId === filter.studentId))
        .sort((first, second) => first.submittedAt.localeCompare(second.submittedAt)),
    );

  submitEvidence = async (input: Omit<PaymentEvidence, 'id' | 'status' | 'submittedAt'>) => {
    await this.respond(() => {
      if (input.amountKobo <= 0) throw new ApiError('Enter the amount you paid.');
      if (input.bankReference.trim().length < 4) throw new ApiError('Enter the bank transfer reference.');
      // Evidence posts nothing to the ledger: only a bursar's confirmation does (PRD §4.9).
      this.state.evidence.push({ ...input, id: this.nextId('evd'), status: 'submitted', submittedAt: new Date().toISOString() });
    });
    this.emit();
  };

  confirmEvidence = async (id: string, actorId: string) => {
    const receipt = await this.respond(() => {
      const paymentEvidence = this.state.evidence.find((candidate) => candidate.id === id);
      if (!paymentEvidence || paymentEvidence.status !== 'submitted') throw new ApiError('Only submitted evidence can be confirmed.');
      const student = this.findStudent(paymentEvidence.studentId);
      const code = this.state.school.campuses.find((campus) => campus.id === student.campusId)!.code;
      this.state.receiptSeq[code] = (this.state.receiptSeq[code] ?? 0) + 1;
      const receiptNo = `BPS-${code}-2026-${String(this.state.receiptSeq[code]).padStart(6, '0')}`;
      const term = termToPay(this.state.ledger.filter((ledgerEntry) => ledgerEntry.studentId === student.id), this.state.school.session, this.state.school.currentTerm);
      this.state.ledger.push({ id: this.nextId('led'), studentId: student.id, date: DEMO_TODAY, kind: 'payment', description: `Bank transfer ${paymentEvidence.bankReference}`, amountKobo: -paymentEvidence.amountKobo, receiptNo, term });
      Object.assign(paymentEvidence, { status: 'confirmed', reviewedBy: actorId, receiptNo });
      return receiptNo;
    });
    this.emit();
    return receipt;
  };

  rejectEvidence = async (id: string, note: string, actorId: string, status: 'rejected' | 'clarification_requested') => {
    await this.respond(() => {
      const paymentEvidence = this.state.evidence.find((candidate) => candidate.id === id);
      if (!paymentEvidence || paymentEvidence.status !== 'submitted') throw new ApiError('Only submitted evidence can be reviewed.');
      if (note.trim().length < 8) throw new ApiError('Tell the parent why, in at least 8 characters.');
      Object.assign(paymentEvidence, { status, reviewNote: note.trim(), reviewedBy: actorId });
    });
    this.emit();
  };

  announcements = (filter: { guardianId?: string; studentId?: string; staffView?: { campusId: string | null; classGroupIds?: string[] } }) =>
    this.respond(() => {
      const list = [...this.state.announcements].sort((first, second) => second.publishedAt.localeCompare(first.publishedAt));
      if (filter.studentId) {
        const me = this.state.students.find((student) => student.id === filter.studentId);
        return me ? list.filter((announcement) => audienceIncludes(announcement.audience, me)) : [];
      }
      if (filter.guardianId) {
        // Families see announcements whose audience includes one of their actively enrolled children.
        const guardian = this.state.guardians.find((candidate) => candidate.id === filter.guardianId);
        const kids = this.state.students.filter((student) => guardian?.studentIds.includes(student.id));
        return list.filter((announcement) => kids.some((student) => audienceIncludes(announcement.audience, student)));
      }
      const staffView = filter.staffView;
      if (!staffView) return list;
      return list.filter((announcement) => {
        switch (announcement.audience.type) {
          case 'school': return true;
          case 'staff': return announcement.audience.campusId === null || !staffView.campusId || announcement.audience.campusId === staffView.campusId;
          case 'campus': return !staffView.campusId || announcement.audience.campusId === staffView.campusId;
          case 'class': {
            const classGroup = this.state.classGroups.find((candidate) => candidate.id === (announcement.audience as { classGroupId: string }).classGroupId);
            return staffView.classGroupIds ? staffView.classGroupIds.includes(classGroup?.id ?? '') : !staffView.campusId || classGroup?.campusId === staffView.campusId;
          }
        }
      });
    });

  audienceReach = (audience: Audience) =>
    this.respond(() => ({
      ...reachOf(audience, this.state.students, this.state.guardians),
      staff: audience.type === 'staff' ? this.state.staff.filter((staffMember) => !audience.campusId || staffMember.campusId === audience.campusId).length : 0,
    }));

  publishAnnouncement = async (input: NewAnnouncement, authorId: string) => {
    const created = await this.respond(() => {
      if (input.title.trim().length < 5) throw new ApiError('Give the announcement a clear title.');
      if (input.body.trim().length < 10) throw new ApiError('Add the details parents need.');
      const total = input.audience.type === 'staff' ? this.state.staff.length : reachOf(input.audience, this.state.students, this.state.guardians).guardians.length;
      const announcement: Announcement = { ...input, title: input.title.trim(), body: input.body.trim(), id: this.nextId('ann'), authorId, publishedAt: new Date().toISOString(), reached: total - Math.floor(total * 0.03) };
      this.state.announcements.push(announcement);
      return announcement;
    });
    this.emit();
    return created;
  };

  conversations = (filter: { guardianId?: string; staffId?: string; officeCampusId?: string | null }) =>
    this.respond(() =>
      this.state.conversations
        .filter((conversation) => {
          if (filter.guardianId) return conversation.guardianId === filter.guardianId;
          if (filter.staffId && handlers(conversation).includes(filter.staffId)) return true;
          if (filter.officeCampusId !== undefined && conversation.to.kind === 'office') {
            const student = this.state.students.find((candidate) => candidate.id === conversation.studentId);
            return filter.officeCampusId === null || student?.campusId === filter.officeCampusId;
          }
          return false;
        })
        .sort((first, second) => (second.messages.at(-1)?.sentAt ?? '').localeCompare(first.messages.at(-1)?.sentAt ?? '')),
    );

  /** Staff a parent may message about this child: everyone who teaches the child's class (PRD §4.8). */
  messageableStaff = (studentId: string) =>
    this.respond(() => this.contactsFor(studentId));

  private contactsFor(studentId: string): { staffId: string; label: string }[] {
    const student = this.findStudent(studentId);
    const classGroup = this.state.classGroups.find((candidate) => candidate.id === student.classGroupId);
    const rows = this.state.teaching.filter((teachingAssignment) => teachingAssignment.classGroupId === student.classGroupId);
    const ids = [...new Set(rows.sort((first, second) => Number(second.kind === 'class_teacher') - Number(first.kind === 'class_teacher')).map((row) => row.staffId))];
    return ids
      .filter((id) => this.state.staff.find((staffMember) => staffMember.id === id)?.employmentStatus === 'active')
      .map((id) => {
        const form = rows.some((row) => row.staffId === id && row.kind === 'class_teacher');
        const subjects = rows.filter((row) => row.staffId === id && row.subject).map((row) => row.subject!);
        const role = form ? (classGroup?.classTeacherId === id ? 'Class teacher' : 'Assistant class teacher') : subjects.join(', ');
        return { staffId: id, label: `${this.state.staff.find((staffMember) => staffMember.id === id)!.fullName} (${role})` };
      });
  }

  private conversation(id: string): Conversation {
    const conversation = this.state.conversations.find((candidate) => candidate.id === id);
    if (!conversation) throw new ApiError('Conversation not found');
    return conversation;
  }

  private newMessage(author: { type: 'guardian' | 'staff'; id: string }, body: string) {
    const sentAt = new Date().toISOString();
    const outside = author.type === 'guardian' && !withinHours(this.state.school.communicationHours, sentAt);
    return { id: this.nextId('msg'), authorType: author.type, authorId: author.id, body: body.trim(), sentAt, readAt: null, ...(outside ? { outsideHours: true } : {}) };
  }

  sendMessage = async (conversationId: string, author: { type: 'guardian' | 'staff'; id: string }, body: string) => {
    await this.respond(() => {
      const conversation = this.conversation(conversationId);
      if (!body.trim()) throw new ApiError('Write a message first.');
      if (author.type === 'guardian' && conversation.guardianId !== author.id) throw new ApiError('This conversation is not yours.');
      conversation.messages.push(this.newMessage(author, body));
      if (author.type === 'guardian') conversation.status = 'open'; // a parent's reply reopens a resolved conversation
      if (author.type === 'staff' && conversation.to.kind === 'office' && !conversation.ownerId) conversation.ownerId = author.id; // replying takes ownership
    });
    this.emit();
  };

  startConversation = async (input: { studentId: string; guardianId: string; to: Conversation['to']; subject: string; body: string }) => {
    const conversation = await this.respond(() => {
      const guardian = this.state.guardians.find((candidate) => candidate.id === input.guardianId);
      if (!guardian?.studentIds.includes(input.studentId)) throw new ApiError('You can only message the school about your own children.');
      if (input.to.kind === 'staff') {
        const staffId = input.to.staffId;
        if (!this.contactsFor(input.studentId).some((contact) => contact.staffId === staffId)) throw new ApiError('You can message the teachers who teach your child, or the school office.');
      }
      if (input.subject.trim().length < 3 || !input.body.trim()) throw new ApiError('Add a subject and a message.');
      const newConversation: Conversation = {
        id: this.nextId('cnv'), studentId: input.studentId, guardianId: input.guardianId, to: input.to, subject: input.subject.trim(), status: 'open',
        ownerId: input.to.kind === 'office' ? null : undefined, reported: false,
        messages: [this.newMessage({ type: 'guardian', id: input.guardianId }, input.body)],
      };
      this.state.conversations.push(newConversation);
      return newConversation;
    });
    this.emit();
    return conversation;
  };

  /** Read indicators: the reader has seen every message from the other side. */
  markRead = async (conversationId: string, reader: { type: 'guardian' | 'staff' }) => {
    let changed = false;
    await this.respond(() => {
      const at = new Date().toISOString();
      for (const message of this.conversation(conversationId).messages) {
        if (message.authorType !== reader.type && !message.readAt) { message.readAt = at; changed = true; }
      }
    });
    if (changed) this.emit();
  };

  /** Response ownership: who in school answers this conversation. */
  assignConversation = async (conversationId: string, staffId: string) => {
    await this.respond(() => {
      const conversation = this.conversation(conversationId);
      const member = this.state.staff.find((staffMember) => staffMember.id === staffId && staffMember.employmentStatus === 'active');
      if (!member) throw new ApiError('Choose a current member of staff.');
      if (member.campusId !== this.findStudent(conversation.studentId).campusId && member.role !== 'Proprietor') throw new ApiError('Choose someone on the child’s campus.');
      conversation.ownerId = staffId;
    });
    this.emit();
  };

  resolveConversation = async (conversationId: string) => {
    await this.respond(() => {
      const conversation = this.conversation(conversationId);
      if (conversation.reported) throw new ApiError('A reported conversation stays open until leadership has reviewed it.');
      conversation.status = 'resolved';
    });
    this.emit();
  };

  /** Escalation to the head of the child's campus, who joins the conversation. */
  escalateConversation = async (conversationId: string, by: { type: 'guardian' | 'staff'; id: string }, reason: string) => {
    await this.respond(() => {
      const conversation = this.conversation(conversationId);
      if (conversation.escalation) throw new ApiError('This conversation has already been escalated.');
      if (reason.trim().length < 5) throw new ApiError('Say briefly why you are escalating.');
      if (by.type === 'guardian' && conversation.guardianId !== by.id) throw new ApiError('This conversation is not yours.');
      const head = this.state.staff.find((staffMember) => staffMember.role === 'Principal' && staffMember.campusId === this.findStudent(conversation.studentId).campusId && staffMember.employmentStatus === 'active');
      if (!head) throw new ApiError('No head teacher or principal is set up for this campus.');
      if (handlers(conversation).includes(head.id)) throw new ApiError('The head of the campus already handles this conversation.');
      conversation.escalation = { toStaffId: head.id, byType: by.type, byId: by.id, reason: reason.trim(), at: new Date().toISOString() };
      conversation.status = 'open';
    });
    this.emit();
  };

  updateCommunicationHours = async (hours: CommunicationHours) => {
    await this.respond(() => {
      const problem = validateHours(hours);
      if (problem) throw new ApiError(problem);
      this.state.school.communicationHours = { ...hours, days: [...hours.days].sort() };
    });
    this.emit();
  };

  updateAttendanceTimes = async (list: AttendanceTimes[], actorId: string) => {
    await this.respond(() => {
      if (!this.staffMay(actorId, 'settings.manage')) throw new ApiError('Only school management can change attendance times.');
      for (const attendanceTimes of list) {
        const problem = validateTimes(attendanceTimes);
        if (problem) throw new ApiError(`${this.state.school.campuses.find((campus) => campus.id === attendanceTimes.campusId)?.name ?? 'Campus'}, ${attendanceTimes.section === 'all' ? 'whole campus' : attendanceTimes.section}: ${problem}`);
      }
      const keys = list.map((attendanceTimes) => `${attendanceTimes.campusId}|${attendanceTimes.section}`);
      if (new Set(keys).size !== keys.length) throw new ApiError('Each campus and section can only have one set of times.');
      this.state.school.attendanceTimes = list.map((attendanceTimes) => ({ ...attendanceTimes }));
    });
    this.emit();
  };

  /** Who a scanned card belongs to: a student (attendance, identity) or a parent authorised to collect. */
  cardHolder = (scan: CardScan) =>
    this.respond(() => {
      if (scan.kind === 'student') {
        const student = this.state.students.find((candidate) => candidate.nurturaId === scan.nurturaId);
        if (!student) throw new ApiError('No student has this card ID.');
        return { kind: 'student' as const, student };
      }
      const guardian = this.state.guardians.find((candidate) => candidate.id === scan.guardianId);
      if (!guardian) throw new ApiError('This pickup card is not recognised. Do not release a child on it; contact the office.');
      return { kind: 'pickup' as const, guardian, children: this.state.students.filter((student) => guardian.studentIds.includes(student.id) && student.status === 'active') };
    });

  /** Communication reporting for leaders (PRD §4.8): counts only, never message content. */
  communicationReport = (campusId: string | null) =>
    this.respond(() => {
      const now = Date.now();
      const inScope = this.state.conversations.filter((conversation) => campusId === null || this.findStudent(conversation.studentId).campusId === campusId);
      const awaiting = inScope.filter(awaitingSchool);
      const times = inScope.map(firstResponseMinutes).filter((minutes): minutes is number => minutes !== null).sort((first, second) => first - second);
      const byStaff = new Map<string, number>();
      for (const conversation of awaiting) for (const id of handlers(conversation).length ? handlers(conversation) : ['office']) byStaff.set(id, (byStaff.get(id) ?? 0) + 1);
      return {
        open: inScope.filter((conversation) => conversation.status === 'open').length,
        resolved: inScope.filter((conversation) => conversation.status === 'resolved').length,
        awaiting: awaiting.length,
        waitingOverADay: awaiting.filter((conversation) => now - Date.parse(conversation.messages.at(-1)!.sentAt) > 86_400_000).length,
        unownedOffice: inScope.filter((conversation) => conversation.to.kind === 'office' && !conversation.ownerId && conversation.status === 'open').length,
        escalated: inScope.filter((conversation) => conversation.escalation && conversation.status === 'open').length,
        reported: inScope.filter((conversation) => conversation.reported).length,
        medianFirstResponseMinutes: times.length ? times[Math.floor(times.length / 2)]! : null,
        awaitingByHandler: [...byStaff.entries()].map(([staffId, count]) => ({ staffId, count })).sort((first, second) => second.count - first.count),
      };
    });

  // Meeting requests (M11) ---------------------------------------------------------------------------

  meetings = (filter: { guardianId?: string; staffId?: string }) =>
    this.respond(() =>
      this.state.meetings
        .filter((meeting) => (filter.guardianId ? meeting.guardianId === filter.guardianId : meeting.staffId === filter.staffId))
        .sort((first, second) => second.createdAt.localeCompare(first.createdAt)),
    );

  requestMeeting = async (input: Pick<MeetingRequest, 'studentId' | 'guardianId' | 'staffId' | 'reason' | 'mode' | 'slots'>) => {
    const created = await this.respond(() => {
      const guardian = this.state.guardians.find((candidate) => candidate.id === input.guardianId);
      if (!guardian?.studentIds.includes(input.studentId)) throw new ApiError('You can only request meetings about your own children.');
      if (!this.contactsFor(input.studentId).some((contact) => contact.staffId === input.staffId)) throw new ApiError('Choose one of your child’s teachers.');
      if (input.reason.trim().length < 5) throw new ApiError('Say briefly what you would like to discuss.');
      if (input.slots.length < 1 || input.slots.length > 3) throw new ApiError('Offer between one and three times.');
      const communicationHours = this.state.school.communicationHours;
      for (const slot of input.slots) {
        if (slot.date <= DEMO_TODAY) throw new ApiError('Choose times from tomorrow onwards.');
        if (!isSchoolDay(this.state.school.session, slot.date)) throw new ApiError(`${slot.date} is not a school day.`);
        if (slot.time < communicationHours.startsAt || slot.time >= communicationHours.endsAt) throw new ApiError(`Choose times between ${communicationHours.startsAt} and ${communicationHours.endsAt}.`);
      }
      if (new Set(input.slots.map((slot) => `${slot.date} ${slot.time}`)).size !== input.slots.length) throw new ApiError('Each time you offer must be different.');
      const meetingRequest: MeetingRequest = { ...input, reason: input.reason.trim(), id: this.nextId('mtg'), status: 'requested', createdAt: new Date().toISOString() };
      this.state.meetings.push(meetingRequest);
      return meetingRequest;
    });
    this.emit();
    return created;
  };

  respondMeeting = async (id: string, staffId: string, answer: { slot: { date: string; time: string }; note?: string } | { decline: string }) => {
    await this.respond(() => {
      const meeting = this.state.meetings.find((candidate) => candidate.id === id);
      if (!meeting || meeting.staffId !== staffId) throw new ApiError('Meeting request not found');
      if (meeting.status !== 'requested') throw new ApiError('This request has already been answered.');
      if ('decline' in answer) {
        if (answer.decline.trim().length < 5) throw new ApiError('Give the parent a short reason, and suggest another way to talk if you can.');
        Object.assign(meeting, { status: 'declined', responseNote: answer.decline.trim() });
      } else {
        if (!meeting.slots.some((slot) => slot.date === answer.slot.date && slot.time === answer.slot.time)) throw new ApiError('Choose one of the times the parent offered.');
        Object.assign(meeting, { status: 'confirmed', confirmedSlot: answer.slot, responseNote: answer.note?.trim() || undefined });
      }
      meeting.respondedAt = new Date().toISOString();
    });
    this.emit();
  };

  cancelMeeting = async (id: string, guardianId: string) => {
    await this.respond(() => {
      const meeting = this.state.meetings.find((candidate) => candidate.id === id);
      if (!meeting || meeting.guardianId !== guardianId) throw new ApiError('Meeting request not found');
      if (meeting.status === 'declined' || meeting.status === 'cancelled') throw new ApiError('This request is already closed.');
      meeting.status = 'cancelled';
    });
    this.emit();
  };

  reportConversation = async (conversationId: string) => {
    await this.respond(() => {
      const conversation = this.state.conversations.find((candidate) => candidate.id === conversationId);
      if (!conversation) throw new ApiError('Conversation not found');
      conversation.reported = true;
    });
    this.emit();
  };

  // Admissions (M12) -----------------------------------------------------------------------------------

  applications = (campusId: string | null) =>
    this.respond(() => this.state.applications.filter((application) => campusId === null || application.campusId === campusId).sort((first, second) => second.createdAt.localeCompare(first.createdAt)));

  private application(id: string): AdmissionApplication {
    const application = this.state.applications.find((candidate) => candidate.id === id);
    if (!application) throw new ApiError('Application not found');
    return application;
  }

  private move(admissionApplication: AdmissionApplication, to: ApplicationStatus, actorId: string, note?: string) {
    if (!canMove(admissionApplication.status, to)) throw new ApiError(`An application that is “${STATUS_LABEL[admissionApplication.status]}” cannot move to “${STATUS_LABEL[to]}”.`);
    admissionApplication.status = to;
    admissionApplication.history.push({ at: new Date().toISOString(), status: to, by: actorId, ...(note?.trim() ? { note: note.trim() } : {}) });
  }

  createApplication = async (input: NewApplication, actorId: string) => {
    const created = await this.respond(() => this.addApplication(input, actorId));
    this.emit();
    return created;
  };

  /**
   * Bulk upload: each row is validated exactly like a single application. Valid rows are added; rows that fail
   * are reported with the reason and nothing is half-saved for them.
   */
  importApplications = async (inputs: NewApplication[], actorId: string) => {
    const results = await this.respond(() => {
      if (inputs.length === 0) throw new ApiError('There are no applicants to import.');
      if (inputs.length > 500) throw new ApiError('Upload at most 500 applicants at a time.');
      const actor = this.personaOfStaff(actorId);
      if (!actor || !can(actor, 'admissions.manage')) throw new ApiError('Only school leadership manages admissions.');
      return inputs.map((input) => {
        try {
          if (actor.campusId && input.campusId !== actor.campusId) throw new ApiError('You can only add applicants to your own campus.');
          return { ok: true as const, reference: this.addApplication(input, actorId).reference };
        } catch (error) {
          if (!(error instanceof ApiError)) throw error;
          return { ok: false as const, error: error.message };
        }
      });
    });
    this.emit();
    return results;
  };

  private addApplication(input: NewApplication, actorId: string): AdmissionApplication {
    const { child, guardian } = input;
    if (child.firstName.trim().length < 2 || child.lastName.trim().length < 2) throw new ApiError('Enter the child’s first name and surname.');
    if (!child.dateOfBirth || child.dateOfBirth >= DEMO_TODAY) throw new ApiError('Enter the child’s date of birth.');
    if (guardian.fullName.trim().length < 3) throw new ApiError('Enter the parent or guardian’s full name.');
    const phone = normalisePhone(guardian.phone);
    if (!phone) throw new ApiError('Enter a Nigerian mobile number, such as 0803 123 4567.');
    if (guardian.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardian.email.trim())) throw new ApiError('That email address does not look right.');
    const section = sectionOfLevel(input.levelSought);
    if (section === 'Senior Secondary' && !input.stream) throw new ApiError('Choose the stream the child is applying for.');
    const same = (firstName: string, lastName: string, dateOfBirth: string) => firstName.toLowerCase() === child.firstName.trim().toLowerCase() && lastName.toLowerCase() === child.lastName.trim().toLowerCase() && dateOfBirth === child.dateOfBirth;
    if (this.state.students.some((student) => student.status === 'active' && same(student.firstName, student.lastName, student.dateOfBirth))) throw new ApiError('This child is already a student of the school.');
    if (this.state.applications.some((application) => isOpen(application.status) && same(application.child.firstName, application.child.lastName, application.child.dateOfBirth))) throw new ApiError('There is already an open application for this child.');
    const applicationNumber = this.state.applications.length + 11;
    const at = new Date().toISOString();
    if (child.religion && !(RELIGIONS as readonly string[]).includes(child.religion)) throw new ApiError('Choose a religion from the list, or leave it blank.');
    const optional = (value?: string) => value?.trim().slice(0, 60) || undefined;
    const admissionApplication: AdmissionApplication = {
      ...input, stream: section === 'Senior Secondary' ? input.stream : undefined, id: this.nextId('app'), reference: `APP-2026-${String(applicationNumber).padStart(4, '0')}`,
      child: { ...child, firstName: child.firstName.trim(), middleName: optional(child.middleName), lastName: child.lastName.trim(), religion: child.religion || undefined, denomination: optional(child.denomination) },
      guardian: { ...guardian, fullName: guardian.fullName.trim(), phone, email: guardian.email?.trim() || null },
      previousSchool: input.previousSchool?.trim() || null, notes: input.notes?.trim() || null,
      status: 'applied', history: [{ at, status: 'applied', by: actorId }], createdAt: at,
    };
    this.state.applications.push(admissionApplication);
    return admissionApplication;
  }

  scheduleAssessment = async (id: string, when: { date: string; time: string }, actorId: string) => {
    await this.respond(() => {
      const admissionApplication = this.application(id);
      if (when.date <= DEMO_TODAY) throw new ApiError('Choose a date from tomorrow onwards.');
      if (!isSchoolDay(this.state.school.session, when.date)) throw new ApiError('Choose a school day.');
      this.move(admissionApplication, 'assessment', actorId, `Booked for ${when.date} at ${when.time}`);
      admissionApplication.assessment = { date: when.date, time: when.time };
    });
    this.emit();
  };

  recordAssessment = async (id: string, score: number, remark: string) => {
    await this.respond(() => {
      const admissionApplication = this.application(id);
      if (admissionApplication.status !== 'assessment' || !admissionApplication.assessment) throw new ApiError('Book the assessment first.');
      if (admissionApplication.assessment.date > DEMO_TODAY) throw new ApiError('You can record the result after the assessment has taken place.');
      if (!Number.isInteger(score) || score < 0 || score > 100) throw new ApiError('Enter a score from 0 to 100.');
      admissionApplication.assessment = { ...admissionApplication.assessment, score, remark: remark.trim() };
    });
    this.emit();
  };

  decideApplication = async (id: string, decision: 'offered' | 'declined' | 'accepted' | 'withdrawn', note: string, actorId: string) => {
    await this.respond(() => {
      const admissionApplication = this.application(id);
      if ((decision === 'declined' || decision === 'withdrawn') && note.trim().length < 5) throw new ApiError('Record the reason; the family may ask.');
      this.move(admissionApplication, decision, actorId, note);
      if (decision === 'declined' || decision === 'withdrawn') admissionApplication.decisionNote = note.trim();
    });
    this.emit();
  };

  /** Acceptance → enrolment: creates the student, links or creates the guardian, and raises this term's fees. */
  enrolApplicant = async (id: string, classGroupId: string, actorId: string) => {
    const studentId = await this.respond(() => {
      const admissionApplication = this.application(id);
      if (admissionApplication.status !== 'accepted') throw new ApiError('Only an accepted offer can be enrolled.');
      const classGroup = this.state.classGroups.find((candidate) => candidate.id === classGroupId);
      if (!classGroup || classGroup.campusId !== admissionApplication.campusId || classGroup.level !== admissionApplication.levelSought) throw new ApiError(`Choose a ${admissionApplication.levelSought} class on the same campus.`);
      if (admissionApplication.stream && classGroup.stream !== admissionApplication.stream) throw new ApiError(`Choose a ${admissionApplication.stream} class.`);
      const taken = new Set(this.state.students.map((student) => student.nurturaId));
      let nurturaId = '';
      do nurturaId = `BPS-${Array.from({ length: 7 }, () => ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)]).join('')}`; while (taken.has(nurturaId));
      const nextAdmissionNumber = Math.max(...this.state.students.map((student) => Number(student.admissionNo.split('/').at(-1)) || 0)) + 1;
      const student: Student = {
        id: this.nextId('stu'), nurturaId, admissionNo: `BPS/2026/${String(nextAdmissionNumber).padStart(4, '0')}`, firstName: admissionApplication.child.firstName, middleName: admissionApplication.child.middleName, lastName: admissionApplication.child.lastName,
        dateOfBirth: admissionApplication.child.dateOfBirth, sex: admissionApplication.child.sex, religion: admissionApplication.child.religion, denomination: admissionApplication.child.denomination, campusId: admissionApplication.campusId, classGroupId, status: 'active',
      };
      this.state.students.push(student);
      const existing = this.state.guardians.find((guardian) => guardian.phone === admissionApplication.guardian.phone);
      if (existing) existing.studentIds.push(student.id);
      else this.state.guardians.push({ id: this.nextId('grd'), ...admissionApplication.guardian, hasApp: false, studentIds: [student.id] });
      const fees = FEES[classGroup.section];
      const term = this.state.school.currentTerm;
      const date = DEMO_TODAY;
      this.state.ledger.push(
        { id: `led-${student.id}-inv-1`, studentId: student.id, date, kind: 'invoice', description: `Tuition, ${term}`, amountKobo: fees.tuition * 100, term },
        { id: `led-${student.id}-inv-2`, studentId: student.id, date, kind: 'invoice', description: 'Books and materials', amountKobo: fees.books * 100, term },
        { id: `led-${student.id}-inv-3`, studentId: student.id, date, kind: 'invoice', description: 'Development levy', amountKobo: DEVELOPMENT_LEVY * 100, term },
      );
      this.move(admissionApplication, 'enrolled', actorId, `Enrolled in ${classGroup.displayName}`);
      admissionApplication.enrolledStudentId = student.id;
      return student.id;
    });
    this.emit();
    return studentId;
  };

  // Timetable (M12) ----------------------------------------------------------------------------------

  timetable = (filter: { classGroupId?: string; staffId?: string }) =>
    this.respond(() => this.state.timetable.filter((timetableSlot) => (filter.classGroupId ? timetableSlot.classGroupId === filter.classGroupId : timetableSlot.staffId === filter.staffId)));

  /** Change one lesson. The teacher comes from teaching assignments; a clash with their other classes is refused. */
  setTimetableSlot = async (classGroupId: string, day: number, period: number, subject: string | null, actorId: string) => {
    await this.respond(() => {
      const classGroup = this.state.classGroups.find((candidate) => candidate.id === classGroupId);
      if (!classGroup) throw new ApiError('Class not found');
      this.requireTimetableEditor(actorId, classGroup.campusId);
      if (subject && !classGroup.subjects.includes(subject)) throw new ApiError(`${classGroup.displayName} does not take ${subject}.`);
      const rest = this.state.timetable.filter((timetableSlot) => !(timetableSlot.classGroupId === classGroupId && timetableSlot.day === day && timetableSlot.period === period));
      if (subject) {
        const staffId = teacherFor(this.state.teaching, classGroupId, subject);
        const clash = clashFor(rest, { classGroupId, day, period, staffId, subject }, combinedClasses(this.state.classGroups));
        if (clash) throw new ApiError(`${this.staffName(staffId!)} is teaching ${clash.subject} in ${this.state.classGroups.find((clashClass) => clashClass.id === clash.classGroupId)?.displayName} at that time.`);
        rest.push({ classGroupId, day, period, subject, staffId });
      }
      this.state.timetable = rest;
    });
    this.emit();
  };

  private requireTimetableEditor(actorId: string, campusId: string) {
    const actor = this.personaOfStaff(actorId);
    if (!actor || !can(actor, 'timetable.edit')) throw new ApiError('The principal, head mistress or academic deputy edits the timetable.');
    if (actor.campusId && actor.campusId !== campusId) throw new ApiError('You can only change your own campus’s timetable.');
  }

  timetableRules = () => this.respond(() => this.state.timetableRules);

  /**
   * Generate a campus's timetable from the school's rules. `apply: false` previews only. Lessons of other
   * campuses stay fixed, so a teacher who also works there is never double-booked.
   */
  generateTimetable = async (campusId: string, rules: TimetableRules, actorId: string, apply: boolean) => {
    const result = await this.respond(() => {
      this.requireTimetableEditor(actorId, campusId);
      const classes = this.state.classGroups.filter((classGroup) => classGroup.campusId === campusId);
      if (classes.length === 0) throw new ApiError('This campus has no classes.');
      const problem = validateRules(classes, rules);
      if (problem) throw new ApiError(problem);
      const ids = new Set(classes.map((classGroup) => classGroup.id));
      const fixed = this.state.timetable.filter((timetableSlot) => !ids.has(timetableSlot.classGroupId));
      const { slots, unplaced } = generateTimetable(classes, this.state.teaching, rules, fixed);
      if (apply) {
        this.state.timetable = [...fixed, ...slots];
        this.state.timetableRules = structuredClone(rules);
      }
      return { lessons: slots.length, classes: classes.length, unplaced };
    });
    if (apply) this.emit();
    return result;
  };

  private staffName = (id: string) => this.state.staff.find((staffMember) => staffMember.id === id)?.fullName ?? 'This teacher';

  // Lesson plans (M12) -------------------------------------------------------------------------------

  lessonPlans = (filter: { staffId?: string; campusId?: string | null; weekStarting?: string }) =>
    this.respond(() =>
      this.state.lessonPlans.filter((lessonPlan) => {
        if (filter.weekStarting && lessonPlan.weekStarting !== filter.weekStarting) return false;
        if (filter.staffId) return lessonPlan.staffId === filter.staffId;
        const campus = this.state.classGroups.find((classGroup) => classGroup.id === lessonPlan.classGroupId)?.campusId;
        return filter.campusId === null || filter.campusId === undefined || campus === filter.campusId;
      }),
    );

  saveLessonPlan = async (input: Pick<LessonPlan, 'staffId' | 'classGroupId' | 'subject' | 'weekStarting' | 'topic' | 'objectives' | 'activities' | 'resources' | 'evaluation'>, submit: boolean) => {
    await this.respond(() => {
      if (!this.state.teaching.some((teachingAssignment) => teachingAssignment.staffId === input.staffId && teachingAssignment.classGroupId === input.classGroupId && teachingAssignment.subject === input.subject)) throw new ApiError('You can only write plans for subjects you teach.');
      const existing = this.state.lessonPlans.find((lessonPlan) => lessonPlan.staffId === input.staffId && lessonPlan.classGroupId === input.classGroupId && lessonPlan.subject === input.subject && lessonPlan.weekStarting === input.weekStarting);
      if (existing && (existing.status === 'submitted' || existing.status === 'approved')) throw new ApiError('This plan is with your reviewer and cannot be changed now.');
      if (submit && (input.topic.trim().length < 3 || input.objectives.trim().length < 10 || input.activities.trim().length < 10)) throw new ApiError('Add a topic, objectives and activities before submitting.');
      const now = new Date().toISOString();
      const fields = { topic: input.topic.trim(), objectives: input.objectives.trim(), activities: input.activities.trim(), resources: input.resources.trim(), evaluation: input.evaluation.trim(), updatedAt: now, status: submit ? ('submitted' as const) : ('draft' as const), ...(submit ? { submittedAt: now } : {}) };
      if (existing) Object.assign(existing, fields);
      else this.state.lessonPlans.push({ ...input, ...fields, id: this.nextId('lp') });
    });
    this.emit();
  };

  reviewLessonPlan = async (id: string, approve: boolean, note: string, reviewerId: string) => {
    await this.respond(() => {
      const lessonPlan = this.state.lessonPlans.find((candidate) => candidate.id === id);
      if (!lessonPlan) throw new ApiError('Lesson plan not found');
      if (lessonPlan.status !== 'submitted') throw new ApiError('Only submitted plans can be reviewed.');
      if (lessonPlan.staffId === reviewerId) throw new ApiError('You cannot review your own plan.');
      if (!approve && note.trim().length < 5) throw new ApiError('Tell the teacher what to change.');
      Object.assign(lessonPlan, { status: approve ? 'approved' : 'returned', reviewedBy: reviewerId, reviewedAt: new Date().toISOString(), reviewNote: note.trim() || undefined });
    });
    this.emit();
  };

  // Student development (M13) -------------------------------------------------------------------------

  /**
   * Heads, deputies and counsellors may observe any child on their campus; a teacher only the children in a
   * class they teach. The proprietor oversees but does not write observations.
   */
  private mayObserve(staffId: string, studentId: string): boolean {
    const student = this.findStudent(studentId);
    const persona = this.personaOfStaff(staffId);
    if (persona && can(persona, 'observation.record_any')) {
      const member = this.state.staff.find((staffMember) => staffMember.id === staffId);
      return persona.campusId === null || member?.campusId === student.campusId || !!member?.alsoAt?.includes(student.campusId);
    }
    return this.state.teaching.some((teachingAssignment) => teachingAssignment.staffId === staffId && teachingAssignment.classGroupId === student.classGroupId);
  }

  observations = (filter: { studentId?: string; classGroupId?: string; guardianId?: string }) =>
    this.respond(() => {
      const kids = filter.guardianId ? this.state.guardians.find((guardian) => guardian.id === filter.guardianId)?.studentIds ?? [] : null;
      return this.state.observations
        .filter((observation) => (kids ? kids.includes(observation.studentId) && observation.visibility === 'parents' && !observation.withdrawn : filter.studentId ? observation.studentId === filter.studentId : this.findStudent(observation.studentId).classGroupId === filter.classGroupId))
        // Parents see the current version only, not staff drafting history.
        .map((observation) => (kids ? { ...observation, revisions: [] } : observation))
        .sort((first, second) => second.date.localeCompare(first.date));
    });

  addObservation = async (input: Pick<Observation, 'studentId' | 'category' | 'context' | 'description' | 'nextStep' | 'visibility'>, authorId: string) => {
    await this.respond(() => {
      if (!this.mayObserve(authorId, input.studentId)) throw new ApiError('You can only record observations for children you teach.');
      if (!OBSERVATION_CATEGORIES.includes(input.category)) throw new ApiError('Choose a category.');
      if (input.description.trim().length < 20) throw new ApiError('Describe what you saw in at least a sentence.');
      this.state.observations.push({ ...input, context: input.context.trim(), description: input.description.trim(), nextStep: input.nextStep.trim(), id: this.nextId('obs'), authorId, date: DEMO_TODAY, revisions: [] });
    });
    this.emit();
  };

  /** Observations stay revisable; the earlier wording is kept in the history. */
  reviseObservation = async (id: string, patch: Pick<Observation, 'description' | 'nextStep' | 'visibility'>, by: string) => {
    await this.respond(() => {
      const observation = this.state.observations.find((candidate) => candidate.id === id);
      if (!observation) throw new ApiError('Observation not found');
      if (observation.withdrawn) throw new ApiError('This observation has been withdrawn.');
      if (!this.mayObserve(by, observation.studentId)) throw new ApiError('You can only update observations for children you teach.');
      if (patch.description.trim().length < 20) throw new ApiError('Describe what you saw in at least a sentence.');
      observation.revisions.push({ at: new Date().toISOString(), by: observation.revisions.length ? by : observation.authorId, description: observation.description, nextStep: observation.nextStep, visibility: observation.visibility });
      Object.assign(observation, { description: patch.description.trim(), nextStep: patch.nextStep.trim(), visibility: patch.visibility });
    });
    this.emit();
  };

  /** Delete outright, but only while parents have never been able to see it. */
  deleteObservation = async (id: string, by: string) => {
    await this.respond(() => {
      const observationIndex = this.state.observations.findIndex((observation) => observation.id === id);
      const observationToDelete = this.state.observations[observationIndex];
      if (!observationToDelete) throw new ApiError('Observation not found');
      if (observationToDelete.authorId !== by && !this.staffMay(by, 'observation.withdraw')) throw new ApiError('Only the author or the head can delete an observation.');
      if (wasShared(observationToDelete)) throw new ApiError('Parents have been able to see this observation, so it cannot be deleted. Ask the principal or head mistress to withdraw it.');
      this.state.observations.splice(observationIndex, 1);
    });
    this.emit();
  };

  /** After parents have seen it: hide it from everyone, keep it (and why) in the record. */
  withdrawObservation = async (id: string, by: string, reason: string) => {
    await this.respond(() => {
      const observation = this.state.observations.find((candidate) => candidate.id === id);
      if (!observation) throw new ApiError('Observation not found');
      if (!this.staffMay(by, 'observation.withdraw')) throw new ApiError('Only the principal or head mistress can withdraw an observation.');
      if (observation.withdrawn) throw new ApiError('This observation is already withdrawn.');
      if (reason.trim().length < 5) throw new ApiError('Record why it is being withdrawn.');
      observation.withdrawn = { by, at: new Date().toISOString(), reason: reason.trim() };
    });
    this.emit();
  };

  recognitionCategories = () => this.respond(() => this.state.recognitionCategories);

  recognitions = (filter: { campusId?: string | null; guardianId?: string; studentId?: string }) =>
    this.respond(() => {
      const kids = filter.guardianId ? this.state.guardians.find((guardian) => guardian.id === filter.guardianId)?.studentIds ?? [] : null;
      return this.state.recognitions.filter((recognition) =>
        kids ? kids.includes(recognition.studentId) && recognition.status === 'awarded' : filter.studentId ? recognition.studentId === filter.studentId : filter.campusId == null || this.findStudent(recognition.studentId).campusId === filter.campusId,
      );
    });

  /** Applies a rule-based category's published criteria to every active student in scope and proposes awards. */
  checkEligibility = async (categoryId: string, campusId: string | null, by: string) => {
    const added = await this.respond(() => {
      const category = this.state.recognitionCategories.find((recognitionCategory) => recognitionCategory.id === categoryId);
      if (!category || category.kind !== 'rule') throw new ApiError('Choose a category with published criteria.');
      const term = this.state.school.currentTerm;
      let addedCount = 0;
      for (const student of this.state.students.filter((candidate) => candidate.status === 'active' && (!campusId || candidate.campusId === campusId))) {
        if (this.state.recognitions.some((recognition) => recognition.studentId === student.id && recognition.categoryId === categoryId && recognition.term === term)) continue;
        const previous = this.state.reportCards.filter((reportCard) => reportCard.studentId === student.id).sort((first, second) => second.publishedAt.localeCompare(first.publishedAt))[0];
        const result = checkRule(category, {
          attendance: attendanceRate(this.state.entries.filter((entry) => entry.studentId === student.id)),
          average: caAverage(this.state.scores.filter((score) => score.studentId === student.id)),
          previousAverage: previous ? previous.average : null,
        });
        if (!result.eligible) continue;
        this.state.recognitions.push({ id: this.nextId('rec'), studentId: student.id, categoryId, term, status: 'suggested', reason: result.reason, proposedBy: by });
        addedCount += 1;
      }
      return addedCount;
    });
    this.emit();
    return added;
  };

  nominate = async (studentId: string, categoryId: string, reason: string, by: string) => {
    await this.respond(() => {
      const category = this.state.recognitionCategories.find((recognitionCategory) => recognitionCategory.id === categoryId);
      if (!category || category.kind !== 'nomination') throw new ApiError('Choose a category that takes nominations.');
      if (!this.mayObserve(by, studentId)) throw new ApiError('You can only nominate children you teach.');
      if (reason.trim().length < 15) throw new ApiError('Say what the child did, in a sentence.');
      const term = this.state.school.currentTerm;
      if (this.state.recognitions.some((recognition) => recognition.studentId === studentId && recognition.categoryId === categoryId && recognition.term === term)) throw new ApiError('This child is already proposed for this award this term.');
      this.state.recognitions.push({ id: this.nextId('rec'), studentId, categoryId, term, status: 'nominated', reason: reason.trim(), proposedBy: by });
    });
    this.emit();
  };

  decideRecognition = async (id: string, award: boolean, note: string, by: string) => {
    await this.respond(() => {
      const recognition = this.state.recognitions.find((candidate) => candidate.id === id);
      if (!recognition) throw new ApiError('Not found');
      if (recognition.status !== 'suggested' && recognition.status !== 'nominated') throw new ApiError('This has already been decided.');
      if (!this.staffMay(by, 'recognition.decide')) throw new ApiError('Awards are decided by school leadership.');
      if (!award && note.trim().length < 5) throw new ApiError('Record why, so the decision is consistent and explainable.');
      Object.assign(recognition, { status: award ? 'awarded' : 'not_awarded', decidedBy: by, note: note.trim() || undefined });
    });
    this.emit();
  };

  portfolio = (filter: { studentId?: string; guardianId?: string }) =>
    this.respond(() => {
      const kids = filter.guardianId ? this.state.guardians.find((guardian) => guardian.id === filter.guardianId)?.studentIds ?? [] : [filter.studentId];
      return this.state.portfolio.filter((portfolioItem) => kids.includes(portfolioItem.studentId)).sort((first, second) => second.date.localeCompare(first.date));
    });

  addPortfolioItem = async (input: Pick<PortfolioItem, 'studentId' | 'kind' | 'title' | 'description' | 'date'>, by: string) => {
    await this.respond(() => {
      if (!this.mayObserve(by, input.studentId)) throw new ApiError('You can only add to the portfolio of children you teach.');
      if (input.title.trim().length < 3) throw new ApiError('Give the item a title.');
      if (input.date > DEMO_TODAY) throw new ApiError('Use the date it happened.');
      this.state.portfolio.push({ ...input, title: input.title.trim(), description: input.description.trim(), id: this.nextId('pf'), verifiedBy: by, consent: 'not_requested' });
    });
    this.emit();
  };

  requestPortfolioConsent = async (id: string) => {
    await this.respond(() => {
      const portfolioItem = this.state.portfolio.find((candidate) => candidate.id === id);
      if (!portfolioItem) throw new ApiError('Not found');
      if (portfolioItem.consent === 'granted') throw new ApiError('Consent has already been given.');
      portfolioItem.consent = 'requested';
    });
    this.emit();
  };

  /** A parent (or an adult student, for themselves) decides whether the item may be shared outside the school. */
  respondPortfolioConsent = async (id: string, by: { guardianId?: string; studentId?: string }, grant: boolean) => {
    await this.respond(() => {
      const portfolioItem = this.state.portfolio.find((candidate) => candidate.id === id);
      if (!portfolioItem) throw new ApiError('Not found');
      const isParent = !!by.guardianId && !!this.state.guardians.find((guardian) => guardian.id === by.guardianId)?.studentIds.includes(portfolioItem.studentId);
      const isSelf = by.studentId === portfolioItem.studentId && this.age(portfolioItem.studentId) >= 18;
      if (!isParent && !isSelf) throw new ApiError('Only the child’s parent or guardian can decide this.');
      Object.assign(portfolioItem, { consent: grant ? 'granted' : 'refused', consentBy: by.guardianId ?? by.studentId, consentAt: new Date().toISOString() });
    });
    this.emit();
  };

  // Boarding (M14) ------------------------------------------------------------------------------------

  houses = (campusId: string | null) => this.respond(() => this.state.houses.filter((house) => !campusId || house.campusId === campusId));

  rolls = (houseId: string) => this.respond(() => this.state.rolls.filter((roll) => roll.houseId === houseId).sort((first, second) => second.takenAt.localeCompare(first.takenAt)));

  private houseOf = (studentId: string) => this.state.houses.find((house) => house.studentIds.includes(studentId));

  /** Records a roll call. Anyone absent without an exeat raises a missing-student alert straight away. */
  submitRoll = async (houseId: string, date: string, slot: BoardingRoll['slot'], entries: BoardingRoll['entries'], takenBy: string) => {
    const raised = await this.respond(() => {
      const house = this.state.houses.find((candidate) => candidate.id === houseId);
      if (!house) throw new ApiError('House not found');
      if (date > DEMO_TODAY) throw new ApiError('A roll call cannot be taken for a future date.');
      if (this.state.rolls.some((roll) => roll.houseId === houseId && roll.date === date && roll.slot === slot)) throw new ApiError(`The ${slot} roll for ${date} has already been taken.`);
      if (entries.length !== house.studentIds.length || !house.studentIds.every((id) => entries.some((entry) => entry.studentId === id))) throw new ApiError('Mark every boarder in the house.');
      for (const entry of entries.filter((candidate) => candidate.status === 'on_exeat')) {
        if (!this.state.exeats.some((exeat) => exeat.studentId === entry.studentId && (exeat.status === 'out' || exeat.status === 'approved') && exeat.leaveOn <= date)) throw new ApiError('A boarder can only be marked “on exeat” with an approved exeat.');
      }
      const at = new Date().toISOString();
      const roll: BoardingRoll = { id: this.nextId('roll'), houseId, date, slot, takenBy, takenAt: at, entries };
      this.state.rolls.push(roll);
      const missing = missingFrom(entries);
      for (const studentId of missing) {
        this.state.missingAlerts.push({ id: this.nextId('mis'), studentId, rollId: roll.id, raisedAt: at, status: 'open', notified: [{ who: 'House parent', at }, { who: 'Principal', at }, { who: 'Parents (call and SMS)', at }] });
      }
      return missing.length;
    });
    this.emit();
    return raised;
  };

  missingAlerts = (campusId: string | null) =>
    this.respond(() => this.state.missingAlerts.filter((missingAlert) => !campusId || this.findStudent(missingAlert.studentId).campusId === campusId).sort((first, second) => second.raisedAt.localeCompare(first.raisedAt)));

  resolveAlert = async (id: string, note: string, by: string) => {
    await this.respond(() => {
      const missingAlert = this.state.missingAlerts.find((candidate) => candidate.id === id);
      if (!missingAlert) throw new ApiError('Alert not found');
      if (missingAlert.status === 'found') throw new ApiError('Already resolved.');
      if (note.trim().length < 10) throw new ApiError('Record where the child was found and who saw them.');
      Object.assign(missingAlert, { status: 'found', resolvedNote: note.trim(), resolvedBy: by, resolvedAt: new Date().toISOString() });
    });
    this.emit();
  };

  exeats = (filter: { campusId?: string | null; guardianId?: string }) =>
    this.respond(() =>
      this.state.exeats
        .filter((exeat) => (filter.guardianId ? exeat.guardianId === filter.guardianId || !!this.state.guardians.find((guardian) => guardian.id === filter.guardianId)?.studentIds.includes(exeat.studentId) : !filter.campusId || this.findStudent(exeat.studentId).campusId === filter.campusId))
        .sort((first, second) => second.createdAt.localeCompare(first.createdAt)),
    );

  /** Which of a parent's children board, and in which house. */
  boardersOf = (guardianId: string) =>
    this.respond(() => (this.state.guardians.find((guardian) => guardian.id === guardianId)?.studentIds ?? []).map((id) => ({ studentId: id, house: this.houseOf(id)?.name ?? null })).filter((boarder) => boarder.house));

  requestExeat = async (input: Pick<Exeat, 'studentId' | 'guardianId' | 'reason' | 'leaveOn' | 'returnOn' | 'collector'>) => {
    await this.respond(() => {
      if (!this.state.guardians.find((guardian) => guardian.id === input.guardianId)?.studentIds.includes(input.studentId)) throw new ApiError('You can only request an exeat for your own child.');
      if (!this.houseOf(input.studentId)) throw new ApiError('This child is a day student.');
      if (input.leaveOn <= DEMO_TODAY) throw new ApiError('Request at least a day ahead; for emergencies, call the school.');
      if (input.returnOn <= input.leaveOn) throw new ApiError('The return date must be after the day of leaving.');
      if (input.reason.trim().length < 5) throw new ApiError('Give a short reason.');
      const phone = normalisePhone(input.collector.phone);
      if (input.collector.fullName.trim().length < 3 || !phone) throw new ApiError('Give the full name and phone number of the adult collecting the child.');
      if (this.state.exeats.some((exeat) => exeat.studentId === input.studentId && ['requested', 'approved', 'out'].includes(exeat.status) && exeat.leaveOn < input.returnOn && input.leaveOn < exeat.returnOn)) throw new ApiError('There is already an exeat for these dates.');
      this.state.exeats.push({ ...input, reason: input.reason.trim(), collector: { ...input.collector, fullName: input.collector.fullName.trim(), phone }, id: this.nextId('exe'), status: 'requested', createdAt: new Date().toISOString() });
    });
    this.emit();
  };

  decideExeat = async (id: string, approve: boolean, note: string, by: string) => {
    await this.respond(() => {
      const exeat = this.state.exeats.find((candidate) => candidate.id === id);
      if (!exeat) throw new ApiError('Exeat not found');
      if (exeat.status !== 'requested') throw new ApiError('This exeat has already been decided.');
      if (!approve && note.trim().length < 5) throw new ApiError('Tell the parent why.');
      Object.assign(exeat, { status: approve ? 'approved' : 'declined', decidedBy: by, decisionNote: note.trim() || undefined });
    });
    this.emit();
  };

  /** At the gate: the child leaves only with the named collector, on or after the approved date. */
  checkOutExeat = async (id: string, collectorMatches: boolean, by: string) => {
    await this.respond(() => {
      const exeat = this.state.exeats.find((candidate) => candidate.id === id);
      if (!exeat) throw new ApiError('Exeat not found');
      if (exeat.status !== 'approved') throw new ApiError('Only an approved exeat can be checked out.');
      if (exeat.leaveOn > DEMO_TODAY) throw new ApiError(`This exeat starts on ${exeat.leaveOn}.`);
      if (!collectorMatches) throw new ApiError(`Do not release the child: only ${exeat.collector.fullName} may collect. Call the parent and the principal.`);
      Object.assign(exeat, { status: 'out', departedAt: new Date().toISOString(), departureCheckedBy: by });
    });
    this.emit();
  };

  checkInExeat = async (id: string) => {
    await this.respond(() => {
      const exeat = this.state.exeats.find((candidate) => candidate.id === id);
      if (!exeat || exeat.status !== 'out') throw new ApiError('Only a child who is out on exeat can be checked in.');
      Object.assign(exeat, { status: 'returned', returnedAt: new Date().toISOString() });
    });
    this.emit();
  };

  cancelExeat = async (id: string, guardianId: string) => {
    await this.respond(() => {
      const exeat = this.state.exeats.find((candidate) => candidate.id === id);
      if (!exeat || exeat.guardianId !== guardianId) throw new ApiError('Exeat not found');
      if (exeat.status !== 'requested' && exeat.status !== 'approved') throw new ApiError('This exeat can no longer be cancelled.');
      exeat.status = 'cancelled';
    });
    this.emit();
  };

  // CBT and ExamPrep (M15) -------------------------------------------------------------------------------

  private audit(sittingId: string, actor: string, action: string, detail?: string, attemptId?: string) {
    this.state.examAudit.push({ at: new Date(this.examNow()).toISOString(), sittingId, actor, action, ...(detail ? { detail } : {}), ...(attemptId ? { attemptId } : {}) });
  }

  private paperOf = (sittingId: string) => {
    const sitting = this.state.sittings.find((candidate) => candidate.id === sittingId);
    if (!sitting) throw new ApiError('Sitting not found');
    return { sitting, paper: this.state.papers.find((paper) => paper.id === sitting.paperId)! };
  };

  /** Applies the passage of time on the exam clock: auto-submit, sitting close, review open and expiry. */
  private tickExams() {
    const now = this.examNow();
    for (const sitting of this.state.sittings) {
      if (!sitting.closedAt && now >= Date.parse(sitting.hardCloseAt)) {
        sitting.closedAt = sitting.hardCloseAt;
        this.audit(sitting.id, 'system', 'sitting.closed', 'Hard close reached');
      }
    }
    this.state.attempts = this.state.attempts.map((attempt) => {
      const { sitting, paper } = this.paperOf(attempt.sittingId);
      const next = advance(attempt, sitting, paper, now);
      if (next.autoSubmitted && !attempt.autoSubmitted) this.audit(attempt.sittingId, 'system', 'attempt.auto_submitted', undefined, attempt.id);
      return next;
    });
  }

  private questionsOf = (paper: ExamPaper) => paper.questionIds.map((id) => this.state.questions.find((question) => question.id === id)!);

  private requireStaffMay(actorId: string, action: Action, message: string) {
    if (!this.staffMay(actorId, action)) throw new ApiError(message);
  }

  /** Who may mark theory and send scores on: approvers, the paper's author, and whoever teaches its subject in its class. */
  private mayMark(paper: ExamPaper, actorId: string) {
    return this.staffMay(actorId, 'exam.approve') || paper.authorId === actorId
      || this.state.teaching.some((teachingAssignment) => teachingAssignment.staffId === actorId && teachingAssignment.classGroupId === paper.classGroupId && teachingAssignment.subject === paper.subject);
  }

  examClock = () => this.respond(() => { this.tickExams(); return { now: new Date(this.examNow()).toISOString() }; });

  /** Demo only: stands in for waiting. A real server's clock cannot be moved. */
  advanceExamClock = async (minutes: number) => {
    await this.respond(() => {
      this.examClockOffsetMs += minutes * 60_000;
      this.tickExams();
    });
    this.emit();
  };

  // Desks (enrolled CBT devices) ---------------------------------------------------------------------------

  // shortcut: tokens are listed so the demo can open each desk's screen; a real server shows a token once, at registration.
  examDevices = (campusId: string | null) => this.respond(() => this.state.examDevices.filter((examDevice) => !campusId || examDevice.campusId === campusId).map(({ failedSignIns: _failedSignIns, ...examDevice }) => examDevice));

  registerDevice = async (label: string, campusId: string, actorId: string) => {
    const device = await this.respond(() => {
      this.requireStaffMay(actorId, 'exam.schedule', 'Only the exam officer, a head or the VP (academics) can register exam desks.');
      const name = label.trim();
      if (name.length < 3 || name.length > 40) throw new ApiError('Name the desk, e.g. “CBT room, desk 17”.');
      if (this.state.examDevices.some((examDevice) => examDevice.campusId === campusId && examDevice.label.toLowerCase() === name.toLowerCase())) throw new ApiError('A desk with that name is already registered on this campus.');
      const examDevice: ExamDevice = { id: this.nextId('dev'), label: name, campusId, enrolledAt: new Date().toISOString(), token: crypto.randomUUID() };
      this.state.examDevices.push(examDevice);
      return examDevice;
    });
    this.emit();
    return device;
  };

  private deviceByToken(token: string): ExamDevice {
    const device = token ? this.state.examDevices.find((examDevice) => examDevice.token === token) : undefined;
    if (!device) throw new ApiError('This desk is not registered for exams. Ask the exam officer to register it.');
    return device;
  }

  /** The attempt a desk is showing: its latest one that hasn't closed. */
  private liveAttemptOn(device: ExamDevice) {
    return this.state.attempts.filter((attempt) => attempt.deviceId === device.id && attempt.state !== 'closed').sort((first, second) => (second.startedAt ?? '').localeCompare(first.startedAt ?? ''))[0];
  }

  // Question bank ---------------------------------------------------------------------------------------------

  /** Approvers see the whole bank; everyone else sees their own questions and those for subjects they teach (answers included, so not wider). */
  questionBank = (actorId: string, subject?: string) =>
    this.respond(() => {
      const everything = this.staffMay(actorId, 'exam.approve');
      // Subject assignments only: a secondary form teacher doesn't teach every subject in their class.
      const taught = new Set(this.state.teaching.filter((teachingAssignment) => teachingAssignment.staffId === actorId && teachingAssignment.subject).map((teachingAssignment) => teachingAssignment.subject!));
      return this.state.questions.filter((question) => (!subject || question.subject === subject) && (everything || question.authorId === actorId || taught.has(question.subject)));
    });

  private cleanQuestion(input: QuestionInput): Omit<Question, 'id' | 'authorId'> {
    const stem = input.stem.trim();
    if (stem.length < 5) throw new ApiError('Write the question in full.');
    if (input.topic.trim().length < 3) throw new ApiError('Give the topic, for analysis by topic.');
    if (!input.subject.trim() || !input.level.trim()) throw new ApiError('Choose the subject and class level.');
    if (input.image && !/^data:image\/(png|jpeg|gif|webp);base64,/.test(input.image)) throw new ApiError('The picture must be a PNG, JPEG, GIF or WebP image.');
    if (input.image && input.image.length > 700_000) throw new ApiError('The picture is too large. Use one under 500 KB.');
    const common = { kind: input.kind, subject: input.subject.trim(), level: input.level.trim(), topic: input.topic.trim(), stem, explanation: input.explanation.trim(), ...(input.image ? { image: input.image } : {}) };
    if (input.kind === 'objective') {
      const options = input.options.map((option) => option.trim());
      if (options.length < 4 || options.length > 5 || options.some((option) => !option)) throw new ApiError('Give four or five options (A–D or A–E).');
      if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) throw new ApiError('Each option must be different.');
      if (!Number.isInteger(input.answer) || input.answer! < 0 || input.answer! >= options.length) throw new ApiError('Mark the correct option.');
      return { ...common, options, answer: input.answer, marks: 1 };
    }
    if (input.kind === 'gap') {
      if (/_{3,}/.test(stem) === false) throw new ApiError('Mark each blank in the question with three underscores: ___');
      const gapAnswers = (input.gapAnswers ?? []).map((accepted) => accepted.map((answer) => answer.trim()).filter(Boolean));
      if (gapAnswers.length !== blankCount(stem) || gapAnswers.some((accepted) => accepted.length === 0)) throw new ApiError('Give the correct answer for every blank.');
      return { ...common, options: [], gapAnswers, marks: gapAnswers.length };
    }
    if (!Number.isInteger(input.marks) || input.marks! < 1 || input.marks! > 50) throw new ApiError('Give the question between 1 and 50 marks.');
    return { ...common, options: [], marks: input.marks!, markingGuide: input.markingGuide?.trim() ?? '' };
  }

  addQuestion = async (input: QuestionInput, authorId: string) => {
    await this.respond(() => {
      this.requireStaffMay(authorId, 'exam.author', 'Only teachers and academic leaders can add exam questions.');
      this.state.questions.push({ ...this.cleanQuestion(input), id: this.nextId('q'), authorId });
    });
    this.emit();
  };

  /** Edit a question until a paper using it is submitted for approval; after that it is locked with the paper. */
  updateQuestion = async (id: string, input: QuestionInput, actorId: string) => {
    await this.respond(() => {
      const question = this.state.questions.find((candidate) => candidate.id === id);
      if (!question) throw new ApiError('Question not found');
      if (question.authorId !== actorId && !this.staffMay(actorId, 'exam.approve')) throw new ApiError('Only the author or an approver can edit this question.');
      if (this.state.papers.some((paper) => paper.status !== 'draft' && paper.status !== 'returned' && paper.questionIds.includes(id))) throw new ApiError('This question is in a paper that is waiting for approval or approved, so it can’t change now.');
      this.state.questions = this.state.questions.map((candidate) => (candidate.id === id ? { ...this.cleanQuestion(input), id, authorId: question.authorId } : candidate));
    });
    this.emit();
  };

  // Papers ------------------------------------------------------------------------------------------------------

  /** Approvers and schedulers see every paper; authors see their own and approved ones. */
  papers = (actorId: string) =>
    this.respond(() => {
      const everything = this.staffMay(actorId, 'exam.approve') || this.staffMay(actorId, 'exam.schedule');
      return this.state.papers
        .filter((paper) => everything || paper.authorId === actorId || paper.status === 'approved')
        .map((paper) => ({ ...paper, questionCount: paper.questionIds.length, totalMarks: maxMarks(this.questionsOf(paper)) }));
    });

  savePaper = async (input: PaperInput & { id?: string }, actorId: string) => {
    const id = await this.respond(() => {
      this.requireStaffMay(actorId, 'exam.author', 'Only teachers and academic leaders can draft papers.');
      const existing = input.id ? this.state.papers.find((paper) => paper.id === input.id) : undefined;
      if (input.id && !existing) throw new ApiError('Paper not found');
      if (existing && existing.status !== 'draft' && existing.status !== 'returned') throw new ApiError('This paper is waiting for approval or approved, so it can’t change.');
      if (existing && existing.authorId !== actorId && !this.staffMay(actorId, 'exam.approve')) throw new ApiError('Only the author or an approver can edit this paper.');
      const classGroup = this.state.classGroups.find((candidate) => candidate.id === input.classGroupId);
      if (input.title.trim().length < 5) throw new ApiError('Give the paper a clear title.');
      if (!classGroup) throw new ApiError('Choose the class.');
      if (!classGroup.subjects.includes(input.subject)) throw new ApiError(`${classGroup.displayName} doesn’t take ${input.subject}.`);
      const questionIds = [...new Set(input.questionIds)];
      if (!questionIds.length) throw new ApiError('Add at least one question.');
      if (questionIds.some((questionId) => this.state.questions.find((question) => question.id === questionId)?.subject !== input.subject)) throw new ApiError(`Every question must be a ${input.subject} question.`);
      if (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 5 || input.durationMinutes > 240) throw new ApiError('Set a duration between 5 and 240 minutes.');
      if (input.review.enabled && (!Number.isInteger(input.review.durationMinutes) || input.review.durationMinutes < 1 || input.review.durationMinutes > 60)) throw new ApiError('Set a review window between 1 and 60 minutes, or turn review off.');
      const fields = {
        title: input.title.trim(), subject: input.subject, classGroupId: classGroup.id, kind: input.kind, questionIds, durationMinutes: input.durationMinutes, review: input.review, shuffle: input.shuffle,
        ...(input.kind === 'examprep' && input.board ? { board: input.board } : {}),
        ...(input.kind === 'school_exam' && input.countsTowards ? { countsTowards: input.countsTowards } : {}),
      };
      if (existing) {
        delete existing.board;
        delete existing.countsTowards;
        Object.assign(existing, fields, { status: 'draft' as const });
        return existing.id;
      }
      const paper: ExamPaper = { ...fields, id: this.nextId('pap'), status: 'draft', authorId: actorId };
      this.state.papers.push(paper);
      return paper.id;
    });
    this.emit();
    return id;
  };

  submitPaper = async (id: string, actorId: string) => {
    await this.respond(() => {
      const paper = this.state.papers.find((candidate) => candidate.id === id);
      if (!paper) throw new ApiError('Paper not found');
      if (paper.authorId !== actorId && !this.staffMay(actorId, 'exam.approve')) throw new ApiError('Only the author can submit this paper.');
      if (paper.status !== 'draft' && paper.status !== 'returned') throw new ApiError('This paper has already been submitted.');
      paper.status = 'submitted';
      delete paper.returnNote;
    });
    this.emit();
  };

  /** Approval locks the paper and its questions. Someone other than the author approves (four eyes). */
  approvePaper = async (id: string, actorId: string) => {
    await this.respond(() => {
      this.requireStaffMay(actorId, 'exam.approve', 'Only a head or the VP (academics) can approve papers.');
      const paper = this.state.papers.find((candidate) => candidate.id === id);
      if (!paper) throw new ApiError('Paper not found');
      if (paper.status !== 'submitted') throw new ApiError('Only a submitted paper can be approved.');
      if (paper.authorId === actorId) throw new ApiError('Another approver must approve a paper you wrote.');
      Object.assign(paper, { status: 'approved', approvedBy: actorId, approvedAt: new Date().toISOString() });
    });
    this.emit();
  };

  returnPaper = async (id: string, note: string, actorId: string) => {
    await this.respond(() => {
      this.requireStaffMay(actorId, 'exam.approve', 'Only a head or the VP (academics) can return papers.');
      const paper = this.state.papers.find((candidate) => candidate.id === id);
      if (!paper) throw new ApiError('Paper not found');
      if (paper.status !== 'submitted') throw new ApiError('Only a submitted paper can be returned.');
      if (note.trim().length < 5) throw new ApiError('Tell the author what to change.');
      Object.assign(paper, { status: 'returned', returnNote: note.trim() });
    });
    this.emit();
  };

  // Sittings ----------------------------------------------------------------------------------------------------

  sittings = (campusId: string | null) =>
    this.respond(() => {
      this.tickExams();
      const now = this.examNow();
      return this.state.sittings
        .filter((sitting) => !campusId || sitting.campusId === campusId)
        .map(({ password: _password, ...sitting }) => {
          const paper = this.state.papers.find((candidate) => candidate.id === sitting.paperId)!;
          const sittingAttempts = this.state.attempts.filter((attempt) => attempt.sittingId === sitting.id);
          return {
            ...sitting, paper: { ...paper, questionIds: [] as string[], questionCount: paper.questionIds.length },
            phase: (sittingClosed({ ...sitting, password: '' }, now) ? 'closed' : now < Date.parse(sitting.scheduledStart) ? 'scheduled' : 'open') as 'scheduled' | 'open' | 'closed',
            started: sittingAttempts.length, inProgress: sittingAttempts.filter((examAttempt) => examAttempt.state === 'in_progress').length,
          };
        })
        .sort((first, second) => second.scheduledStart.localeCompare(first.scheduledStart));
    });

  /** Schedule an approved paper. Hard close = start + late-entry window + duration, so the last entrant gets full time. */
  scheduleSitting = async (input: { paperId: string; start: string; entryMinutes: number; password: string; candidateIds: string[] }, actorId: string) => {
    const id = await this.respond(() => {
      this.requireStaffMay(actorId, 'exam.schedule', 'Only the exam officer, a head or the VP (academics) can schedule exams.');
      const paper = this.state.papers.find((candidate) => candidate.id === input.paperId);
      if (!paper || paper.status !== 'approved') throw new ApiError('Only an approved paper can be scheduled.');
      const classGroup = this.state.classGroups.find((candidate) => candidate.id === paper.classGroupId)!;
      const start = Date.parse(input.start);
      if (Number.isNaN(start) || start <= this.examNow()) throw new ApiError('Choose a start time in the future.');
      if (!Number.isInteger(input.entryMinutes) || input.entryMinutes < 0 || input.entryMinutes > 60) throw new ApiError('Late entry can stay open for 0 to 60 minutes.');
      if (!PASSWORD_PATTERN.test(input.password.trim())) throw new ApiError('The password needs 6 to 20 letters, digits or hyphens.');
      const eligible = new Set(this.activeIn(classGroup.id).map((student) => student.id));
      const candidateIds = [...new Set(input.candidateIds)];
      if (!candidateIds.length) throw new ApiError('Choose at least one candidate.');
      if (candidateIds.some((studentId) => !eligible.has(studentId))) throw new ApiError(`Candidates must be current students of ${classGroup.displayName}.`);
      const entryClosesAt = start + input.entryMinutes * 60_000;
      const hardCloseAt = entryClosesAt + paper.durationMinutes * 60_000;
      const password = input.password.trim().toUpperCase();
      // The desk finds the sitting by its password, so two sittings open on one campus at once need different passwords.
      if (this.state.sittings.some((sitting) => sitting.campusId === classGroup.campusId && samePassword(password, sitting.password) && Date.parse(sitting.scheduledStart) < hardCloseAt && start < Date.parse(sitting.hardCloseAt))) throw new ApiError('Another sitting on this campus uses that password at the same time. Choose a different one.');
      const sitting: ExamSitting = {
        id: this.nextId('sit'), paperId: paper.id, campusId: classGroup.campusId, scheduledStart: new Date(start).toISOString(), entryClosesAt: new Date(entryClosesAt).toISOString(), hardCloseAt: new Date(hardCloseAt).toISOString(),
        candidateIds, password, scheduledBy: actorId, resultsReleased: false, mode: 'cloud',
      };
      this.state.sittings.push(sitting);
      this.audit(sitting.id, actorId, 'sitting.scheduled', `${candidateIds.length} candidates`);
      return sitting.id;
    });
    this.emit();
    return id;
  };

  /** Cancel a sitting that hasn't opened (e.g. scheduled by mistake). */
  cancelSitting = async (sittingId: string, actorId: string) => {
    await this.respond(() => {
      this.requireStaffMay(actorId, 'exam.schedule', 'Only the exam officer, a head or the VP (academics) can cancel exams.');
      const { sitting } = this.paperOf(sittingId);
      if (this.examNow() >= Date.parse(sitting.scheduledStart)) throw new ApiError('This sitting has already opened, so it can’t be cancelled.');
      this.state.sittings = this.state.sittings.filter((candidate) => candidate.id !== sittingId);
      this.state.examAudit = this.state.examAudit.filter((event) => event.sittingId !== sittingId);
    });
    this.emit();
  };

  /** Invigilator console: candidates, attempt states and the desk password; never question content. */
  sittingConsole = (sittingId: string, actorId: string) =>
    this.respond(() => {
      this.tickExams();
      if (!this.staffMay(actorId, 'exam.invigilate') && !this.staffMay(actorId, 'exam.schedule')) throw new ApiError('Only invigilators and exam schedulers can open the exam console.');
      const { sitting, paper } = this.paperOf(sittingId);
      return {
        now: new Date(this.examNow()).toISOString(),
        sitting,
        paper: { ...paper, questionIds: [] as string[], questionCount: paper.questionIds.length, totalMarks: maxMarks(this.questionsOf(paper)) },
        candidates: sitting.candidateIds.map((studentId) => {
          const attempt = this.state.attempts.find((candidate) => candidate.sittingId === sittingId && candidate.studentId === studentId);
          return { studentId, attempt: attempt ? { ...attempt, answers: {}, theoryMarks: {}, answered: Object.keys(attempt.answers).length } : null };
        }),
        audit: this.state.examAudit.filter((event) => event.sittingId === sittingId).sort((first, second) => second.at.localeCompare(first.at)),
      };
    });

  extendAttempt = async (attemptId: string, minutes: number, reason: string, by: string) => {
    await this.respond(() => {
      this.tickExams();
      const examAttempt = this.attempt(attemptId);
      const { sitting, paper } = this.paperOf(examAttempt.sittingId);
      if (examAttempt.state !== 'in_progress') throw new ApiError('Only a candidate who is still writing can be given extra time.');
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 30) throw new ApiError('Give between 1 and 30 minutes.');
      if (reason.trim().length < 10) throw new ApiError('Record the reason, for example a verified power cut at the desk.');
      examAttempt.extensionSeconds += minutes * 60;
      examAttempt.extensionReason = reason.trim();
      examAttempt.deadlineAt = deadlineFor(examAttempt.startedAt!, paper, examAttempt.extensionSeconds, sitting);
      this.audit(examAttempt.sittingId, by, 'attempt.extended', `${minutes} min: ${reason.trim()}${examAttempt.deadlineAt === sitting.hardCloseAt ? ' (capped at the sitting’s hard close)' : ''}`, examAttempt.id);
    });
    this.emit();
  };

  private attempt(id: string): ExamAttempt {
    const attempt = this.state.attempts.find((candidate) => candidate.id === id);
    if (!attempt) throw new ApiError('Attempt not found');
    return attempt;
  }

  voidAttempt = async (attemptId: string, reason: string, by: string) => {
    await this.respond(() => {
      this.tickExams();
      const examAttempt = this.attempt(attemptId);
      if (examAttempt.state !== 'in_progress') throw new ApiError('Only an attempt in progress can be voided.');
      if (reason.trim().length < 10) throw new ApiError('A reason is required to void an attempt.');
      Object.assign(examAttempt, { state: 'closed', closedAt: new Date(this.examNow()).toISOString(), closeReason: 'voided' });
      this.audit(examAttempt.sittingId, by, 'attempt.voided', reason.trim(), examAttempt.id);
    });
    this.emit();
  };

  /** Closes the sitting early, once nobody is still writing. Review (if any) then opens for everyone together. */
  closeSitting = async (sittingId: string, by: string) => {
    await this.respond(() => {
      this.tickExams();
      const { sitting } = this.paperOf(sittingId);
      if (sittingClosed(sitting, this.examNow())) throw new ApiError('The sitting is already closed.');
      if (this.state.attempts.some((attempt) => attempt.sittingId === sittingId && attempt.state === 'in_progress')) throw new ApiError('Candidates are still writing. Wait until they finish, or for the hard close.');
      if (this.examNow() < Date.parse(sitting.entryClosesAt)) throw new ApiError('Late entry is still open. Close the sitting after entry closes.');
      sitting.closedAt = new Date(this.examNow()).toISOString();
      this.audit(sittingId, by, 'sitting.closed', 'Closed by invigilator after all candidates finished');
      this.tickExams();
    });
    this.emit();
  };

  // The candidate's desk -------------------------------------------------------------------------------------------

  /** What the desk shows: the sign-in form, or its current attempt (so a reload resumes where the candidate was). */
  desk = (token: string) =>
    this.respond(() => {
      this.tickExams();
      const device = this.deviceByToken(token);
      const attempt = this.liveAttemptOn(device);
      if (!attempt) return { phase: 'sign_in' as const, now: new Date(this.examNow()).toISOString(), desk: device.label };
      return this.attemptScreen(attempt);
    });

  private attemptScreen(examAttempt: ExamAttempt) {
    const { paper } = this.paperOf(examAttempt.sittingId);
    const student = this.findStudent(examAttempt.studentId);
    const candidate = { name: `${student.firstName} ${student.lastName}`, nurturaId: student.nurturaId };
    const now = new Date(this.examNow()).toISOString();
    const questions = examAttempt.order.map((id) => this.state.questions.find((question) => question.id === id)!);
    const theoryMarks = examAttempt.theoryMarks ?? {};
    // Never the answer key, gap answers, marking guide or explanation while the candidate is writing.
    const shown = (question: Question) => ({ id: question.id, kind: question.kind, stem: question.stem, options: question.options, marks: question.marks, ...(question.image ? { image: question.image } : {}) });
    if (examAttempt.state === 'in_progress') return { phase: 'exam' as const, now, candidate, title: paper.title, deadlineAt: examAttempt.deadlineAt!, answers: examAttempt.answers, questions: questions.map(shown) };
    if (examAttempt.state === 'submitted' || examAttempt.state === 'awaiting_review') return { phase: 'waiting' as const, now, candidate, title: paper.title };
    if (examAttempt.state === 'in_review') {
      const detail = paper.review.detail;
      const withKey = detail === 'correct_answers_and_explanations';
      return {
        phase: 'review' as const, now, candidate, title: paper.title, closesAt: examAttempt.reviewClosesAt!, detail,
        score: scoreOf(examAttempt.answers, questions, theoryMarks), total: maxMarks(questions), toBeMarked: awaitingMarking(examAttempt.answers, questions, theoryMarks).length,
        items: detail === 'score_only' ? [] : questions.map((question) => ({
          ...shown(question), chosen: examAttempt.answers[question.id] ?? null, awarded: autoMarks(question, examAttempt.answers[question.id]) ?? theoryMarks[question.id] ?? null,
          ...(withKey ? { answer: question.answer, gapAnswers: question.gapAnswers?.map((accepted) => accepted[0]!), explanation: question.explanation } : {}),
        })),
      };
    }
    return { phase: 'closed' as const, now, candidate, title: paper.title };
  }

  /** The open sitting on this desk's campus whose password matches, if any. */
  private openSittingFor(device: ExamDevice, password: string) {
    const now = this.examNow();
    return this.state.sittings.find((sitting) => sitting.campusId === device.campusId && samePassword(password, sitting.password) && now >= Date.parse(sitting.scheduledStart) && now <= Date.parse(sitting.entryClosesAt) && !sittingClosed(sitting, now));
  }

  /**
   * Step 1 at the desk: the exam password and the candidate's name. Returns the matching candidates for them to
   * confirm. Wrong guesses are counted per desk, and the error never says which part was wrong.
   */
  deskSignIn = async (token: string, password: string, fullName: string) =>
    this.respond(() => {
      this.tickExams();
      const device = this.deviceByToken(token);
      const now = this.examNow();
      device.failedSignIns = (device.failedSignIns ?? []).filter((at) => now - Date.parse(at) < SIGN_IN_WINDOW_MS);
      if (device.failedSignIns.length >= MAX_FAILED_SIGN_INS) throw new ApiError('Too many tries at this desk. Please ask the invigilator for help.');
      if (this.liveAttemptOn(device)) throw new ApiError('This desk already has an exam in progress.');
      const sitting = this.openSittingFor(device, password);
      const candidates = sitting ? sitting.candidateIds.map((studentId) => this.findStudent(studentId)) : [];
      const matches = sitting ? matchCandidates(fullName, candidates) : [];
      if (!sitting || !matches.length) {
        device.failedSignIns.push(new Date(now).toISOString());
        throw new ApiError('We couldn’t find you. Check the exam password, and type your first and last name as the school has them.');
      }
      const notStarted = matches.filter((student) => !this.state.attempts.some((attempt) => attempt.sittingId === sitting.id && attempt.studentId === student.id));
      if (!notStarted.length) throw new ApiError('You have already started this exam. Please ask the invigilator.');
      return {
        title: this.paperOf(sitting.id).paper.title,
        matches: notStarted.map((student) => ({ studentId: student.id, name: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(' '), className: this.state.classGroups.find((classGroup) => classGroup.id === student.classGroupId)?.displayName ?? '', nurturaId: student.nurturaId })),
      };
    });

  /** Step 2: the candidate confirms these are their details and starts. Their time starts now on the server. */
  deskStart = async (token: string, password: string, studentId: string) => {
    const id = await this.respond(() => {
      this.tickExams();
      const device = this.deviceByToken(token);
      const sitting = this.openSittingFor(device, password);
      if (!sitting) throw new ApiError('Entry to this exam has closed, or the password has changed. Please ask the invigilator.');
      if (!sitting.candidateIds.includes(studentId)) throw new ApiError('This student is not a candidate in this exam.');
      if (this.liveAttemptOn(device)) throw new ApiError('This desk already has an exam in progress.');
      if (this.state.attempts.some((attempt) => attempt.sittingId === sitting.id && attempt.studentId === studentId)) throw new ApiError('You have already started this exam. An attempt cannot be restarted.');
      const { paper } = this.paperOf(sitting.id);
      const startedAt = new Date(this.examNow()).toISOString();
      const attempt: ExamAttempt = {
        id: this.nextId('att'), sittingId: sitting.id, studentId, state: 'in_progress', deviceId: device.id, startedAt, startedBy: 'candidate', extensionSeconds: 0,
        deadlineAt: deadlineFor(startedAt, paper, 0, sitting), order: paper.shuffle ? shuffled(paper.questionIds, `${sitting.id}|${studentId}`) : paper.questionIds, answers: {}, lateAnswers: 0,
      };
      this.state.attempts.push(attempt);
      this.audit(sitting.id, 'candidate', 'attempt.started', `${device.label}; details confirmed at the desk`, attempt.id);
      return attempt.id;
    });
    this.emit();
    return id;
  };

  saveAnswer = async (token: string, questionId: string, answer: AnswerValue) => {
    await this.respond(() => {
      this.tickExams();
      const examAttempt = this.liveAttemptOn(this.deviceByToken(token));
      if (!examAttempt || examAttempt.state !== 'in_progress' || !acceptsAnswer(examAttempt.deadlineAt!, this.examNow())) {
        if (examAttempt) examAttempt.lateAnswers += 1;
        throw new ApiError('Time is up. This answer was not accepted.');
      }
      const question = examAttempt.order.includes(questionId) ? this.state.questions.find((candidate) => candidate.id === questionId) : undefined;
      if (!question) throw new ApiError('Question not in this paper.');
      if (!answerFits(question, answer)) throw new ApiError(question.kind === 'theory' ? 'That answer is too long.' : 'That answer doesn’t fit this question.');
      examAttempt.answers[questionId] = answer;
    });
  };

  submitAttempt = async (token: string) => {
    await this.respond(() => {
      this.tickExams();
      const examAttempt = this.liveAttemptOn(this.deviceByToken(token));
      if (!examAttempt || examAttempt.state !== 'in_progress') throw new ApiError('This attempt has already ended.');
      Object.assign(examAttempt, { state: 'submitted', submittedAt: new Date(this.examNow()).toISOString() });
      this.audit(examAttempt.sittingId, 'candidate', 'attempt.submitted', undefined, examAttempt.id);
      this.tickExams();
    });
    this.emit();
  };

  // Marking and results ----------------------------------------------------------------------------------------------

  /** Theory answers to mark, question by question across candidates. Blank answers score 0 and are left out. */
  markingSheet = (sittingId: string, actorId: string) =>
    this.respond(() => {
      this.tickExams();
      const { sitting, paper } = this.paperOf(sittingId);
      if (!this.mayMark(paper, actorId)) throw new ApiError('Only the paper’s author, its subject teacher or an approver can mark it.');
      if (!sittingClosed(sitting, this.examNow())) throw new ApiError('Marking opens once the sitting closes.');
      const sat = this.state.attempts.filter((attempt) => attempt.sittingId === sittingId && attempt.closeReason !== 'voided');
      return {
        title: paper.title, released: sitting.resultsReleased,
        questions: this.questionsOf(paper).filter((question) => question.kind === 'theory').map((question) => ({
          id: question.id, stem: question.stem, marks: question.marks, markingGuide: question.markingGuide ?? '', ...(question.image ? { image: question.image } : {}),
          answers: sat.filter((attempt) => autoMarks(question, attempt.answers[question.id]) === null).map((attempt) => ({ attemptId: attempt.id, studentId: attempt.studentId, text: attempt.answers[question.id] as string, awarded: attempt.theoryMarks?.[question.id] ?? null })),
        })),
      };
    });

  awardMark = async (attemptId: string, questionId: string, marks: number, actorId: string) => {
    await this.respond(() => {
      this.tickExams();
      const examAttempt = this.attempt(attemptId);
      const { sitting, paper } = this.paperOf(examAttempt.sittingId);
      if (!this.mayMark(paper, actorId)) throw new ApiError('Only the paper’s author, its subject teacher or an approver can mark it.');
      if (!sittingClosed(sitting, this.examNow())) throw new ApiError('Marking opens once the sitting closes.');
      if (sitting.resultsReleased) throw new ApiError('Results are released, so marks can’t change.');
      if (examAttempt.closeReason === 'voided') throw new ApiError('This attempt was voided.');
      const question = this.questionsOf(paper).find((candidate) => candidate.id === questionId);
      if (!question || question.kind !== 'theory') throw new ApiError('Only theory answers are marked by hand.');
      if (!(marks >= 0 && marks <= question.marks && Number.isInteger(marks * 2))) throw new ApiError(`Give between 0 and ${question.marks} marks (halves allowed).`);
      examAttempt.theoryMarks = { ...examAttempt.theoryMarks, [questionId]: marks };
      this.audit(sitting.id, actorId, 'mark.awarded', `${marks}/${question.marks}`, attemptId);
    });
    this.emit();
  };

  /** Staff results: marks and topic analysis for a closed sitting, and what sending to results would write. */
  sittingResults = (sittingId: string) =>
    this.respond(() => {
      this.tickExams();
      const { sitting, paper } = this.paperOf(sittingId);
      if (!sittingClosed(sitting, this.examNow())) throw new ApiError('Results are available once the sitting closes.');
      const paperQuestions = this.questionsOf(paper);
      const total = maxMarks(paperQuestions);
      const component = paper.countsTowards ? this.state.school.assessment.components.find((candidate) => candidate.key === paper.countsTowards) : undefined;
      const rows = sitting.candidateIds.map((studentId) => {
        const attempt = this.state.attempts.find((candidate) => candidate.sittingId === sittingId && candidate.studentId === studentId);
        const sat = attempt && attempt.closeReason !== 'voided';
        const score = sat ? scoreOf(attempt.answers, paperQuestions, attempt.theoryMarks) : null;
        const current = this.state.scores.find((scoreRow) => scoreRow.classGroupId === paper.classGroupId && scoreRow.subject === paper.subject && scoreRow.studentId === studentId);
        return {
          studentId, status: !attempt ? ('absent' as const) : sat ? ('sat' as const) : ('voided' as const), score, toBeMarked: sat ? awaitingMarking(attempt.answers, paperQuestions, attempt.theoryMarks).length : 0,
          topics: sat ? topicBreakdown(attempt.answers, paperQuestions, attempt.theoryMarks) : [],
          // What "send to results" would write into the assessment column, next to what is there now.
          ...(component && current && score !== null ? { columnNow: current[component.key], columnNext: Math.round((score / total) * component.max) } : {}),
        };
      });
      const sat = rows.filter((row) => row.status === 'sat');
      const topics = topicBreakdown({}, paperQuestions).map((topicTotal) => ({ topic: topicTotal.topic, total: topicTotal.total * sat.length, correct: sat.reduce((runningTotal, row) => runningTotal + (row.topics.find((topic) => topic.topic === topicTotal.topic)?.correct ?? 0), 0) }));
      return {
        total, rows, topics, released: sitting.resultsReleased, markingComplete: rows.every((row) => row.toBeMarked === 0), hasTheory: paperQuestions.some((question) => question.kind === 'theory'),
        countsTowards: component ? { key: component.key, label: component.label, max: component.max } : null, sentToResults: sitting.sentToResults ?? null,
      };
    });

  /** Release to parents (and adult students), once everything is marked; parents of the class get an announcement. */
  releaseResults = async (sittingId: string, by: string) => {
    await this.respond(() => {
      this.tickExams();
      const { sitting, paper } = this.paperOf(sittingId);
      if (!sittingClosed(sitting, this.examNow())) throw new ApiError('Release results after the sitting closes.');
      if (sitting.mode === 'local' && !sitting.syncedAt) throw new ApiError('Sync the exam-hall server first, so the released results are the complete set.');
      if (sitting.resultsReleased) throw new ApiError('These results are already released.');
      const paperQuestions = this.questionsOf(paper);
      if (this.state.attempts.some((attempt) => attempt.sittingId === sittingId && attempt.closeReason !== 'voided' && awaitingMarking(attempt.answers, paperQuestions, attempt.theoryMarks).length)) throw new ApiError('Some theory answers are not marked yet. Finish marking first.');
      sitting.resultsReleased = true;
      this.audit(sittingId, by, 'results.released');
      const announcement: Announcement = {
        id: this.nextId('ann'), title: `${paper.title}: results are out`, body: `Results for ${paper.title} are now in the Nurtura app under Exams, for children who sat it. You'll see the score and how they did in each topic.`,
        category: 'exams', audience: { type: 'class', classGroupId: paper.classGroupId }, authorId: by, publishedAt: new Date().toISOString(), reached: reachOf({ type: 'class', classGroupId: paper.classGroupId }, this.state.students, this.state.guardians).guardians.length,
      };
      this.state.announcements.push(announcement);
    });
    this.emit();
  };

  /** School exams: write each candidate's mark, scaled to the column's maximum, into the paper's assessment column. */
  sendSittingToResults = async (sittingId: string, actorId: string) => {
    const updated = await this.respond(() => {
      this.tickExams();
      const { sitting, paper } = this.paperOf(sittingId);
      if (paper.kind !== 'school_exam' || !paper.countsTowards) throw new ApiError('This paper doesn’t count towards a results column.');
      if (!this.mayMark(paper, actorId)) throw new ApiError('Only the subject teacher, the paper’s author or an approver can send these scores to results.');
      if (!sittingClosed(sitting, this.examNow())) throw new ApiError('Send scores after the sitting closes.');
      const paperQuestions = this.questionsOf(paper);
      const total = maxMarks(paperQuestions);
      const sat = this.state.attempts.filter((attempt) => attempt.sittingId === sittingId && attempt.closeReason !== 'voided');
      if (sat.some((attempt) => awaitingMarking(attempt.answers, paperQuestions, attempt.theoryMarks).length)) throw new ApiError('Some theory answers are not marked yet. Finish marking first.');
      const component = this.state.school.assessment.components.find((candidate) => candidate.key === paper.countsTowards)!;
      if (component.key === 'exam' && DEMO_TODAY < this.state.school.assessment.examWindow.startsOn) throw new ApiError('Exam scores can be entered once the examinations begin.');
      let count = 0;
      for (const attempt of sat) {
        const target = this.state.scores.find((scoreRow) => scoreRow.classGroupId === paper.classGroupId && scoreRow.subject === paper.subject && scoreRow.studentId === attempt.studentId);
        if (!target) continue; // moved class since the sitting: the teacher enters it by hand
        Object.assign(target, { [component.key]: Math.round((scoreOf(attempt.answers, paperQuestions, attempt.theoryMarks) / total) * component.max), updatedBy: actorId, updatedAt: new Date().toISOString() });
        count += 1;
      }
      sitting.sentToResults = { at: new Date().toISOString(), by: actorId };
      this.audit(sittingId, actorId, 'results.sent', `${count} scores to ${component.label}`);
      return count;
    });
    this.emit();
    return updated;
  };

  /** Released CBT results for some students: marks and topics only, never question content. */
  private releasedResultsFor(studentIds: string[]) {
    return this.state.attempts
      .filter((attempt) => studentIds.includes(attempt.studentId) && attempt.state === 'closed' && attempt.closeReason !== 'voided')
      .map((attempt) => ({ examAttempt: attempt, ...this.paperOf(attempt.sittingId) }))
      .filter((attemptWithPaper) => attemptWithPaper.sitting.resultsReleased)
      .map(({ examAttempt, sitting, paper }) => {
        const paperQuestions = this.questionsOf(paper);
        return { studentId: examAttempt.studentId, title: paper.title, subject: paper.subject, board: paper.board ?? null, date: sitting.scheduledStart, score: scoreOf(examAttempt.answers, paperQuestions, examAttempt.theoryMarks), total: maxMarks(paperQuestions), topics: topicBreakdown(examAttempt.answers, paperQuestions, examAttempt.theoryMarks) };
      });
  }

  parentExamResults = (guardianId: string) =>
    this.respond(() => {
      this.tickExams();
      return this.releasedResultsFor(this.state.guardians.find((guardian) => guardian.id === guardianId)?.studentIds ?? []);
    });

  /** Students aged 18+ with an active account see their own released results. */
  studentExamResults = (studentId: string) =>
    this.respond(() => {
      this.tickExams();
      return this.releasedResultsFor([studentId]);
    });

  examAuditLog = (sittingId: string) => this.respond(() => this.state.examAudit.filter((event) => event.sittingId === sittingId));

  // Subscription automation, transfers and passkeys (M16) -----------------------------------------------

  /**
   * Pays a subscription invoice through the payment partner. In the demo the partner is simulated and
   * always approves; in production this is a redirect or hosted checkout, confirmed by a signed webhook.
   */
  paySubscriptionInvoice = async (invoiceId: string, method: 'card' | 'transfer', saveCard: boolean, actorId: string) => {
    const ref = await this.respond(() => {
      const subscriptionInvoice = this.state.subscription.invoices.find((invoice) => invoice.id === invoiceId);
      if (!subscriptionInvoice) throw new ApiError('Invoice not found');
      if (subscriptionInvoice.status === 'paid') throw new ApiError('This invoice is already paid.');
      const member = this.state.staff.find((staffMember) => staffMember.id === actorId);
      if (member?.role !== 'Proprietor') throw new ApiError('Only the proprietor pays the subscription.');
      const paymentRef = `PAY-${invoiceId.toUpperCase()}-${String(this.counter + 1).padStart(4, '0')}`;
      Object.assign(subscriptionInvoice, { status: 'paid', paidOn: DEMO_TODAY, paymentRef });
      if (method === 'card' && saveCard) this.state.subscription.savedMethod = { label: 'Card ending 4242' };
      return paymentRef;
    });
    this.emit();
    return ref;
  };

  setAutoRenew = async (on: boolean) => {
    await this.respond(() => {
      if (on && !this.state.subscription.savedMethod) throw new ApiError('Save a card first: pay one invoice by card and tick “Save this card”.');
      this.state.subscription.autoRenew = on;
    });
    this.emit();
  };

  nurturaSchools = (query: string) =>
    this.respond(() => {
      const searchText = query.trim().toLowerCase();
      return searchText.length < 2 ? [] : this.state.nurturaSchools.filter((nurturaSchool) => nurturaSchool.code.toLowerCase().includes(searchText) || nurturaSchool.name.toLowerCase().includes(searchText));
    });

  transfers = (filter: { guardianId?: string; campusId?: string | null }) =>
    this.respond(() =>
      this.state.transfers
        .filter((transfer) => (filter.guardianId ? transfer.guardianId === filter.guardianId : transfer.direction === 'incoming' || !filter.campusId || (transfer.studentId && this.findStudent(transfer.studentId).campusId === filter.campusId)))
        .sort((first, second) => second.createdAt.localeCompare(first.createdAt)),
    );

  /** Starts an outgoing transfer. Nothing leaves the school until a parent agrees. */
  requestTransfer = async (studentId: string, schoolCode: string, include: RecordTransfer['include'], actorId: string) => {
    await this.respond(() => {
      const student = this.findStudent(studentId);
      if (student.status !== 'active') throw new ApiError('Only a current student’s records can be transferred.');
      const school = this.state.nurturaSchools.find((nurturaSchool) => nurturaSchool.code === schoolCode);
      if (!school) throw new ApiError('Choose the receiving school from the Nurtura directory.');
      if (this.state.transfers.some((transfer) => transfer.studentId === studentId && ['awaiting_consent', 'consented'].includes(transfer.status))) throw new ApiError('A transfer for this student is already in progress.');
      const guardian = this.state.guardians.find((candidate) => candidate.studentIds.includes(studentId));
      if (!guardian) throw new ApiError('This student has no parent on record to give consent.');
      this.state.transfers.push({ id: this.nextId('trf'), direction: 'outgoing', studentId, otherSchool: school, include, status: 'awaiting_consent', guardianId: guardian.id, createdBy: actorId, createdAt: new Date().toISOString() });
    });
    this.emit();
  };

  respondTransferConsent = async (id: string, guardianId: string, grant: boolean) => {
    await this.respond(() => {
      const transfer = this.state.transfers.find((candidate) => candidate.id === id);
      if (!transfer || transfer.direction !== 'outgoing' || !transfer.studentId) throw new ApiError('Transfer not found');
      if (!this.state.guardians.find((guardian) => guardian.id === guardianId)?.studentIds.includes(transfer.studentId)) throw new ApiError('Only the child’s parent or guardian can decide this.');
      if (transfer.status !== 'awaiting_consent') throw new ApiError('This has already been decided.');
      Object.assign(transfer, { status: grant ? 'consented' : 'refused', guardianId, consentAt: new Date().toISOString() });
    });
    this.emit();
  };

  /** What would actually be sent: the profile plus the chosen records, and only consented portfolio items. */
  transferPackage = (id: string) =>
    this.respond(() => {
      const transfer = this.state.transfers.find((candidate) => candidate.id === id);
      if (!transfer?.studentId) throw new ApiError('Transfer not found');
      const student = this.findStudent(transfer.studentId);
      const items: string[] = [`Profile: ${student.firstName} ${student.lastName}, born ${student.dateOfBirth}, Nurtura ID ${student.nurturaId}`];
      if (transfer.include.reportCards) items.push(`Report cards: ${this.state.reportCards.filter((reportCard) => reportCard.studentId === student.id).length}`);
      if (transfer.include.attendance) items.push(`Attendance summary: ${attendanceRate(this.state.entries.filter((entry) => entry.studentId === student.id)) ?? '—'}% recently`);
      if (transfer.include.development) items.push(`Observations shared with parents: ${this.state.observations.filter((observation) => observation.studentId === student.id && observation.visibility === 'parents').length}`);
      if (transfer.include.portfolio) {
        const ok = this.state.portfolio.filter((portfolioItem) => portfolioItem.studentId === student.id && portfolioItem.consent === 'granted');
        const withheld = this.state.portfolio.filter((portfolioItem) => portfolioItem.studentId === student.id && portfolioItem.consent !== 'granted').length;
        items.push(`Portfolio items with parental agreement: ${ok.length}${withheld ? ` (${withheld} withheld: no agreement)` : ''}`);
      }
      return items;
    });

  sendTransfer = async (id: string, actorId: string) => {
    await this.respond(() => {
      const transfer = this.state.transfers.find((candidate) => candidate.id === id);
      if (!transfer?.studentId) throw new ApiError('Transfer not found');
      if (transfer.status !== 'consented') throw new ApiError('The parent has not agreed yet.');
      Object.assign(transfer, { status: 'sent', sentAt: new Date().toISOString() });
      Object.assign(this.findStudent(transfer.studentId), { status: 'transferred_out', leftOn: DEMO_TODAY });
      void actorId;
    });
    this.emit();
  };

  cancelTransfer = async (id: string) => {
    await this.respond(() => {
      const transfer = this.state.transfers.find((candidate) => candidate.id === id);
      if (!transfer || !['awaiting_consent', 'consented'].includes(transfer.status)) throw new ApiError('This transfer can no longer be cancelled.');
      transfer.status = 'cancelled';
    });
    this.emit();
  };

  /** Accepting an incoming transfer creates an accepted admission, ready to enrol into a class. */
  acceptIncomingTransfer = async (id: string, campusId: string, actorId: string) => {
    const appId = await this.respond(() => {
      const transfer = this.state.transfers.find((candidate) => candidate.id === id);
      if (!transfer || transfer.direction !== 'incoming' || !transfer.received) throw new ApiError('Transfer not found');
      if (transfer.status !== 'received') throw new ApiError('This transfer has already been handled.');
      const at = new Date().toISOString();
      const applicationNumber = this.state.applications.length + 11;
      const app: AdmissionApplication = {
        id: this.nextId('app'), reference: `APP-2026-${String(applicationNumber).padStart(4, '0')}`, campusId, levelSought: transfer.received.levelSought, child: transfer.received.child, guardian: transfer.received.guardian,
        previousSchool: `${transfer.otherSchool.name}, ${transfer.otherSchool.city} (Nurtura transfer)`, notes: transfer.received.summary.join('; '), status: 'accepted',
        history: [{ at, status: 'applied', by: actorId, note: 'Records received from another Nurtura school' }, { at, status: 'accepted', by: actorId }], createdAt: at,
      };
      this.state.applications.push(app);
      transfer.status = 'accepted';
      return app.id;
    });
    this.emit();
    return appId;
  };

  passkeys = (staffId: string) => this.respond(() => this.state.passkeys.filter((passkey) => passkey.staffId === staffId));

  /** Simulated in the demo. In production this is a WebAuthn registration ceremony verified on the server. */
  addPasskey = async (staffId: string, label: string) => {
    await this.respond(() => {
      if (label.trim().length < 2) throw new ApiError('Name the device, for example “Work laptop”.');
      if (this.state.passkeys.filter((passkey) => passkey.staffId === staffId).length >= 5) throw new ApiError('You can register up to five passkeys.');
      this.state.passkeys.push({ id: this.nextId('pk'), staffId, label: label.trim(), createdAt: new Date().toISOString() });
    });
    this.emit();
  };

  removePasskey = async (id: string, staffId: string) => {
    await this.respond(() => {
      const passkey = this.state.passkeys.find((candidate) => candidate.id === id);
      if (!passkey || passkey.staffId !== staffId) throw new ApiError('Passkey not found');
      this.state.passkeys = this.state.passkeys.filter((storedPasskey) => storedPasskey.id !== id);
    });
    this.emit();
  };

  // Opportunity Network (M17) ------------------------------------------------------------------------------

  private campusLgas = (campusId: string | null) => (campusId === 'cmp-lekki' ? ['Eti-Osa'] : campusId === 'cmp-ikeja' ? ['Ikeja'] : ['Eti-Osa', 'Ikeja']);

  /** Verified organisers' opportunities that reach the school's area. Reported ones are held for moderation. */
  opportunities = (campusId: string | null) =>
    this.respond(() =>
      this.state.opportunities
        .filter((opportunity) => this.state.organisers.find((organiser) => organiser.id === opportunity.organiserId)?.verified && reaches(opportunity, { state: 'Lagos', lgas: this.campusLgas(campusId) }))
        .map((opportunity) => ({
          ...opportunity,
          organiser: this.state.organisers.find((organiser) => organiser.id === opportunity.organiserId)!,
          nominated: this.state.nominations.filter((nomination) => nomination.opportunityId === opportunity.id && !['withdrawn', 'declined', 'suggested'].includes(nomination.status) && (!campusId || this.findStudent(nomination.studentId).campusId === campusId)).length,
          interests: this.state.opportunityInterests.filter((opportunityInterest) => opportunityInterest.opportunityId === opportunity.id && (!campusId || opportunityInterest.campusId === campusId)),
          /** Campuses in this view the opportunity reaches. */
          campuses: this.state.school.campuses.filter((campus) => (!campusId || campus.id === campusId) && reaches(opportunity, { state: 'Lagos', lgas: this.campusLgas(campus.id) })).map((campus) => campus.id),
        }))
        .sort((first, second) => first.deadline.localeCompare(second.deadline)),
    );

  /** Adult students see opportunities they are eligible for. Read-only: nominations go through the school. */
  opportunitiesForStudent = (studentId: string) =>
    this.respond(() => {
      const student = this.findStudent(studentId);
      const level = this.state.classGroups.find((classGroup) => classGroup.id === student.classGroupId)!.level;
      return this.state.opportunities.filter((opportunity) => opportunity.status === 'published' && opportunity.deadline >= DEMO_TODAY && this.state.organisers.find((organiser) => organiser.id === opportunity.organiserId)?.verified && reaches(opportunity, { state: 'Lagos', lgas: this.campusLgas(student.campusId) }) && eligibility(opportunity, { dateOfBirth: student.dateOfBirth, level }).ok);
    });

  eligibleFor = (opportunityId: string, campusId: string | null) =>
    this.respond(() => {
      const opportunity = this.state.opportunities.find((candidate) => candidate.id === opportunityId);
      if (!opportunity) throw new ApiError('Opportunity not found');
      return this.state.students
        .filter((student) => student.status === 'active' && (!campusId || student.campusId === campusId))
        .map((student) => ({ studentId: student.id, ...eligibility(opportunity, { dateOfBirth: student.dateOfBirth, level: this.state.classGroups.find((classGroup) => classGroup.id === student.classGroupId)!.level }) }))
        .filter((eligibilityRow) => eligibilityRow.ok);
    });

  nominations = (filter: { opportunityId?: string; guardianId?: string; studentId?: string }) =>
    this.respond(() => {
      const kids = filter.guardianId ? this.state.guardians.find((guardian) => guardian.id === filter.guardianId)?.studentIds ?? [] : null;
      return this.state.nominations.filter((nomination) =>
        // Parents only hear about a nomination once the head has approved it.
        kids ? kids.includes(nomination.studentId) && nomination.status !== 'suggested' && nomination.status !== 'declined' : filter.studentId ? nomination.studentId === filter.studentId : nomination.opportunityId === filter.opportunityId,
      );
    });

  nominateForOpportunity = async (opportunityId: string, studentId: string, reason: string, by: string) => {
    await this.respond(() => {
      const opportunity = this.state.opportunities.find((candidate) => candidate.id === opportunityId);
      if (!opportunity || opportunity.status !== 'published') throw new ApiError('This opportunity is not open for nominations.');
      if (opportunity.deadline < DEMO_TODAY) throw new ApiError('The deadline has passed.');
      const student = this.findStudent(studentId);
      const eligibilityCheck = eligibility(opportunity, { dateOfBirth: student.dateOfBirth, level: this.state.classGroups.find((classGroup) => classGroup.id === student.classGroupId)!.level });
      if (!eligibilityCheck.ok) throw new ApiError(`Not eligible: ${eligibilityCheck.reason}.`);
      if (this.state.nominations.some((nomination) => nomination.opportunityId === opportunityId && nomination.studentId === studentId && !['withdrawn', 'declined'].includes(nomination.status))) throw new ApiError('Already suggested or nominated.');
      // Teachers the head shared the opportunity with suggest students; the head then decides.
      const interest = this.state.opportunityInterests.find((opportunityInterest) => opportunityInterest.opportunityId === opportunityId && opportunityInterest.campusId === student.campusId);
      if (!interest?.sharedWith.includes(by) || !this.staffMay(by, 'opportunity.suggest')) throw new ApiError('Only teachers the principal or head mistress shared this opportunity with can suggest students.');
      if (reason.trim().length < 10) throw new ApiError('Say why, in a sentence.');
      this.state.nominations.push({ id: this.nextId('nom'), opportunityId, studentId, nominatedBy: by, reason: reason.trim(), status: 'suggested' });
    });
    this.emit();
  };

  respondNominationConsent = async (id: string, guardianId: string, grant: boolean) => {
    await this.respond(() => {
      const nomination = this.state.nominations.find((candidate) => candidate.id === id);
      if (!nomination) throw new ApiError('Nomination not found');
      if (!this.state.guardians.find((guardian) => guardian.id === guardianId)?.studentIds.includes(nomination.studentId)) throw new ApiError('Only the child’s parent or guardian can decide this.');
      if (nomination.status !== 'awaiting_consent') throw new ApiError('This has already been decided.');
      Object.assign(nomination, { status: grant ? 'ready' : 'consent_refused', consentBy: guardianId, consentAt: new Date().toISOString() });
    });
    this.emit();
  };

  private interestFor(id: string): OpportunityInterest {
    const opportunityInterest = this.state.opportunityInterests.find((candidate) => candidate.id === id);
    if (!opportunityInterest) throw new ApiError('Not found');
    return opportunityInterest;
  }

  private requireHeadOf(by: string, campusId: string, action: Action) {
    const actor = this.personaOfStaff(by);
    if (!actor || !can(actor, action)) throw new ApiError('Only the principal or head mistress can do this.');
    if (actor.campusId && actor.campusId !== campusId) throw new ApiError('That is another campus.');
  }

  /** The proprietor or a head says the school is interested. Saying nothing is also fine. */
  markInterest = async (opportunityId: string, campusId: string, by: string) => {
    await this.respond(() => {
      this.requireHeadOf(by, campusId, 'opportunity.interest');
      const opportunity = this.state.opportunities.find((candidate) => candidate.id === opportunityId);
      if (!opportunity || opportunity.status !== 'published') throw new ApiError('This opportunity is not open.');
      if (opportunity.deadline < DEMO_TODAY) throw new ApiError('The deadline has passed.');
      if (!reaches(opportunity, { state: 'Lagos', lgas: this.campusLgas(campusId) })) throw new ApiError('This opportunity is not in that campus’s area.');
      if (this.state.opportunityInterests.some((opportunityInterest) => opportunityInterest.opportunityId === opportunityId && opportunityInterest.campusId === campusId)) throw new ApiError('Interest is already recorded for this campus.');
      this.state.opportunityInterests.push({ id: this.nextId('oi'), opportunityId, campusId, markedBy: by, markedAt: new Date().toISOString(), sharedWith: [], discussion: [] });
    });
    this.emit();
  };

  withdrawInterest = async (id: string, by: string) => {
    await this.respond(() => {
      const opportunityInterest = this.interestFor(id);
      this.requireHeadOf(by, opportunityInterest.campusId, 'opportunity.interest');
      const active = this.state.nominations.some((nomination) => nomination.opportunityId === opportunityInterest.opportunityId && this.findStudent(nomination.studentId).campusId === opportunityInterest.campusId && !['withdrawn', 'declined', 'consent_refused'].includes(nomination.status));
      if (active) throw new ApiError('Students are already suggested or nominated. Withdraw those first.');
      this.state.opportunityInterests = this.state.opportunityInterests.filter((storedInterest) => storedInterest.id !== id);
    });
    this.emit();
  };

  /** The head tells the teachers who should discuss it (it does not go to every teacher). */
  shareInterest = async (id: string, staffIds: string[], brief: string, by: string) => {
    await this.respond(() => {
      const opportunityInterest = this.interestFor(id);
      this.requireHeadOf(by, opportunityInterest.campusId, 'opportunity.approve');
      const ids = [...new Set(staffIds)];
      if (ids.length === 0) throw new ApiError('Choose at least one teacher.');
      for (const staffId of ids) {
        const persona = this.personaOfStaff(staffId);
        const staffMember = this.state.staff.find((candidate) => candidate.id === staffId);
        if (!persona || !can(persona, 'opportunity.suggest') || !staffMember || (staffMember.campusId !== opportunityInterest.campusId && !staffMember.alsoAt?.includes(opportunityInterest.campusId))) throw new ApiError(`${staffMember?.fullName ?? 'That person'} is not a teacher on this campus.`);
      }
      Object.assign(opportunityInterest, { sharedWith: [...new Set([...opportunityInterest.sharedWith, ...ids])], sharedBy: by, sharedAt: new Date().toISOString(), brief: brief.trim() || opportunityInterest.brief });
    });
    this.emit();
  };

  /** Teachers discuss among themselves who could represent the school; the head can read and join in. */
  addInterestNote = async (id: string, text: string, by: string) => {
    await this.respond(() => {
      const opportunityInterest = this.interestFor(id);
      const head = this.personaOfStaff(by);
      const isHead = !!head && can(head, 'opportunity.approve') && (!head.campusId || head.campusId === opportunityInterest.campusId);
      if (!opportunityInterest.sharedWith.includes(by) && !isHead) throw new ApiError('Only the teachers this was shared with, and the head, take part in this discussion.');
      if (text.trim().length < 2) throw new ApiError('Write a message.');
      opportunityInterest.discussion.push({ by, at: new Date().toISOString(), text: text.trim() });
    });
    this.emit();
  };

  /** The head approves a teacher's suggestion (the parent is then asked) or does not take it forward. */
  decideSuggestion = async (id: string, approve: boolean, note: string, by: string) => {
    await this.respond(() => {
      const nomination = this.state.nominations.find((candidate) => candidate.id === id);
      if (!nomination) throw new ApiError('Not found');
      this.requireHeadOf(by, this.findStudent(nomination.studentId).campusId, 'opportunity.approve');
      if (nomination.status !== 'suggested') throw new ApiError('This suggestion has already been decided.');
      if (!approve && note.trim().length < 5) throw new ApiError('Give the teacher a short reason.');
      const opportunity = this.state.opportunities.find((candidate) => candidate.id === nomination.opportunityId)!;
      if (approve && (opportunity.status !== 'published' || opportunity.deadline < DEMO_TODAY)) throw new ApiError('This opportunity is no longer open.');
      Object.assign(nomination, { status: approve ? (opportunity.consentRequired ? 'awaiting_consent' : 'ready') : 'declined', decidedBy: by, decisionNote: note.trim() || undefined });
    });
    this.emit();
  };

  /**
   * The school has registered the child with the organiser itself. Returns the only details the school should
   * give the organiser: name, age, class and school. Never contact details.
   */
  submitNomination = async (id: string, by: string) => {
    const shared = await this.respond(() => {
      const nomination = this.state.nominations.find((candidate) => candidate.id === id);
      if (!nomination) throw new ApiError('Nomination not found');
      this.requireHeadOf(by, this.findStudent(nomination.studentId).campusId, 'opportunity.approve');
      if (nomination.status === 'awaiting_consent') throw new ApiError('Waiting for the parent’s consent.');
      if (nomination.status !== 'ready') throw new ApiError('This nomination cannot be submitted.');
      const opportunity = this.state.opportunities.find((candidate) => candidate.id === nomination.opportunityId)!;
      if (opportunity.deadline < DEMO_TODAY) throw new ApiError('The deadline has passed.');
      Object.assign(nomination, { status: 'submitted', submittedAt: new Date().toISOString() });
      const student = this.findStudent(nomination.studentId);
      return sharedWithOrganiser(student, this.state.classGroups.find((classGroup) => classGroup.id === student.classGroupId)!.displayName.split(' – ')[0]!, this.state.school.name, opportunity.eventDate);
    });
    this.emit();
    return shared;
  };

  withdrawNomination = async (id: string) => {
    await this.respond(() => {
      const nomination = this.state.nominations.find((candidate) => candidate.id === id);
      if (!nomination || nomination.outcome || nomination.status === 'declined') throw new ApiError('This nomination cannot be withdrawn.');
      nomination.status = 'withdrawn';
    });
    this.emit();
  };

  recordOutcome = async (id: string, result: NonNullable<Nomination['outcome']>['result'], note: string, addToPortfolio: boolean, by: string) => {
    await this.respond(() => {
      const nomination = this.state.nominations.find((candidate) => candidate.id === id);
      if (!nomination || nomination.status !== 'submitted') throw new ApiError('Record outcomes for submitted nominations.');
      const opportunity = this.state.opportunities.find((candidate) => candidate.id === nomination.opportunityId)!;
      if (opportunity.eventDate > DEMO_TODAY) throw new ApiError(`Record the outcome after the event on ${opportunity.eventDate}.`);
      if (nomination.outcome) throw new ApiError('Outcome already recorded.');
      nomination.outcome = { result, note: note.trim(), addedToPortfolio: addToPortfolio };
      if (addToPortfolio) {
        const label = { participated: 'participant', finalist: 'finalist', winner: 'winner', not_selected: 'participant' }[result];
        this.state.portfolio.push({ id: this.nextId('pf'), studentId: nomination.studentId, kind: 'competition', title: `${opportunity.title}: ${label}`, description: note.trim(), date: opportunity.eventDate, verifiedBy: by, consent: 'not_requested' });
      }
    });
    this.emit();
  };

  /** Anyone at the school can report an opportunity; it is held from new nominations until moderated. */
  reportOpportunity = async (id: string, reason: string, by: string) => {
    await this.respond(() => {
      const opportunity = this.state.opportunities.find((candidate) => candidate.id === id);
      if (!opportunity) throw new ApiError('Opportunity not found');
      if (reason.trim().length < 10) throw new ApiError('Describe the concern.');
      opportunity.reports.push({ by, reason: reason.trim(), at: new Date().toISOString() });
      opportunity.status = 'under_review';
    });
    this.emit();
  };

  /**
   * Answer a question from the analytics question builder. Teachers are limited to the classes they teach;
   * fee questions are for finance staff and the proprietor only.
   */
  askQuestion = (analyticsQuestion: AnalyticsQuestion, viewerStaffId: string, campusId: string | null) =>
    this.respond(() => {
      const viewer = this.personaOfStaff(viewerStaffId);
      if (!viewer || !can(viewer, 'analytics.query')) throw new ApiError('Analytics questions are for school staff.');
      if (!QUESTION_LABEL[analyticsQuestion.kind]) throw new ApiError('Choose a question.');
      const finance = can(viewer, 'fees.view_school');
      if (QUESTION_NEEDS[analyticsQuestion.kind].finance && !finance) throw new ApiError('Fee balances are only shown to finance staff and the proprietor.');
      if (!Number.isInteger(analyticsQuestion.limit) || analyticsQuestion.limit < 1 || analyticsQuestion.limit > 50) throw new ApiError('Choose how many to list (1 to 50).');
      if (analyticsQuestion.threshold < 0 || analyticsQuestion.threshold > 100) throw new ApiError('Choose a mark between 0 and 100.');
      const scope = viewer.campusId ?? campusId;
      const allowed = this.state.classGroups.filter((classGroup) => (viewer.role === 'teacher' ? (viewer.teaches ?? []).some((teachingAssignment) => teachingAssignment.classGroupId === classGroup.id) : !scope || classGroup.campusId === scope));
      const classes = analyticsQuestion.classGroupId === 'all' ? allowed : allowed.filter((classGroup) => classGroup.id === analyticsQuestion.classGroupId);
      if (classes.length === 0) throw new ApiError(analyticsQuestion.classGroupId === 'all' ? 'You have no classes to ask about.' : 'You can only ask about classes you teach.');
      if (analyticsQuestion.measure.startsWith('subject:') && !classes.some((classGroup) => classGroup.subjects.includes(analyticsQuestion.measure.slice('subject:'.length)))) throw new ApiError('None of these classes takes that subject.');
      const ids = new Set(classes.map((classGroup) => classGroup.id));
      const students = this.state.students.filter((student) => student.status === 'active' && ids.has(student.classGroupId));
      const studentIds = new Set(students.map((student) => student.id));
      const className = (id: string) => this.state.classGroups.find((classGroup) => classGroup.id === id)?.displayName ?? 'Class';
      return runQuestion(analyticsQuestion, {
        students: students.map((student) => ({ id: student.id, name: `${student.firstName} ${student.lastName}`, classGroupId: student.classGroupId })),
        classes: classes.map((classGroup) => ({ id: classGroup.id, name: classGroup.displayName })),
        scores: this.state.scores.filter((score) => studentIds.has(score.studentId)),
        components: this.state.school.assessment.components.map((component) => ({ key: component.key, max: component.max })),
        attendance: this.state.entries.filter((entry) => studentIds.has(entry.studentId)),
        owing: finance ? new Map(students.map((student) => [student.id, Math.max(0, balanceOf(this.state.ledger.filter((ledgerEntry) => ledgerEntry.studentId === student.id)))])) : undefined,
      }, className);
    });

  // Analytics and early warning (M18) ----------------------------------------------------------------------

  /** Read model for dashboards: derived from attendance, assessment and fee records; never stored per child. */
  analytics = (filter: { campusId: string | null; classGroupIds?: string[]; includeFinance: boolean }) =>
    this.respond(() => {
      const students = this.state.students.filter((student) => student.status === 'active' && (!filter.campusId || student.campusId === filter.campusId) && (!filter.classGroupIds || filter.classGroupIds.includes(student.classGroupId)));
      const perStudent = students.map((student) => {
        const ledger = this.state.ledger.filter((ledgerEntry) => ledgerEntry.studentId === student.id);
        const invoiced = ledger.filter((ledgerEntry) => ledgerEntry.kind === 'invoice').reduce((total, ledgerEntry) => total + ledgerEntry.amountKobo, 0);
        const previousReport = this.state.reportCards.filter((reportCard) => reportCard.studentId === student.id).sort((first, second) => second.publishedAt.localeCompare(first.publishedAt))[0];
        const data = {
          attendance: attendanceRate(this.state.entries.filter((entry) => entry.studentId === student.id)),
          average: caAverage(this.state.scores.filter((score) => score.studentId === student.id)),
          previousAverage: previousReport ? previousReport.average : null,
          invoicedKobo: invoiced,
          outstandingKobo: Math.max(0, balanceOf(ledger)),
        };
        return { studentId: student.id, classGroupId: student.classGroupId, campusId: student.campusId, ...data, indicators: indicatorsFor(data, { includeFinance: filter.includeFinance }) };
      });
      const averageOf = (values: (number | null)[]) => { const knownValues = values.filter((value): value is number => value !== null); return knownValues.length ? Math.round((knownValues.reduce((total, value) => total + value, 0) / knownValues.length) * 10) / 10 : null; };
      const group = <GroupKey extends string>(key: (studentRow: (typeof perStudent)[number]) => GroupKey) => {
        const rowsByKey = new Map<GroupKey, typeof perStudent>();
        for (const studentRow of perStudent) rowsByKey.set(key(studentRow), [...(rowsByKey.get(key(studentRow)) ?? []), studentRow]);
        return [...rowsByKey.entries()].map(([id, groupRows]) => ({
          id, students: groupRows.length, attendance: averageOf(groupRows.map((row) => row.attendance)), average: averageOf(groupRows.map((row) => row.average)),
          collected: filter.includeFinance ? Math.round((1 - groupRows.reduce((total, row) => total + row.outstandingKobo, 0) / Math.max(1, groupRows.reduce((total, row) => total + row.invoicedKobo, 0))) * 100) : null,
          flagged: groupRows.filter((row) => levelOf(row.indicators)).length,
        }));
      };
      const dates = [...new Set(this.state.entries.map((entry) => entry.date))].sort();
      const ids = new Set(students.map((student) => student.id));
      const trend = dates.map((date) => {
        const day = this.state.entries.filter((entry) => entry.date === date && ids.has(entry.studentId));
        return { date, rate: day.length ? Math.round((day.filter((attendanceEntry) => attendanceEntry.status === 'present' || attendanceEntry.status === 'late').length / day.length) * 1000) / 10 : null };
      });
      return {
        campuses: group((studentRow) => studentRow.campusId),
        classes: group((studentRow) => studentRow.classGroupId),
        trend,
        warnings: perStudent.filter((studentRow) => levelOf(studentRow.indicators)).map((studentRow) => ({ ...studentRow, level: levelOf(studentRow.indicators)!, notes: this.state.warningNotes.filter((warningNote) => warningNote.studentId === studentRow.studentId) })),
      };
    });

  acknowledgeWarning = async (studentId: string, note: string, by: string) => {
    await this.respond(() => {
      if (note.trim().length < 10) throw new ApiError('Record what was agreed, for example who will speak to the family.');
      this.state.warningNotes.push({ studentId, note: note.trim(), by, at: new Date().toISOString() });
    });
    this.emit();
  };

  // School assistant (M19) ----------------------------------------------------------------------------------

  private pendingActions = new Map<string, { personaId: string; staffId: string; input: NewAnnouncement }>();

  /**
   * Answers a question through permission-checked tools. Identity comes from the session in production; the
   * demo passes the active persona. Every question is audited, and each user has a daily question budget.
   */
  askAssistant = async (persona: Persona, question: string) => {
    const reply = await this.respond(() => {
      const log = (tool: string | null, outcome: AssistantAuditEntry['outcome']) => this.state.assistantAudit.push({ at: new Date().toISOString(), personaId: persona.id, question: question.trim(), tool, outcome });
      const today = new Date().toISOString().slice(0, 10);
      const used = this.state.assistantAudit.filter((assistantAuditEntry) => assistantAuditEntry.personaId === persona.id && assistantAuditEntry.at.startsWith(today)).length;
      if (used >= DAILY_BUDGET) { log(null, 'budget_exceeded'); return { text: `You have used today’s ${DAILY_BUDGET} questions. The limit resets tomorrow; everything is still available in the app’s pages.`, lines: [] as string[] }; }
      const intent = parseQuestion(question);
      const no = (tool: string) => { log(tool, 'not_permitted'); return { text: 'Your role doesn’t have access to that information, so I can’t look it up.', lines: [] as string[] }; };
      const kids = persona.guardianId ? this.state.guardians.find((guardian) => guardian.id === persona.guardianId)?.studentIds ?? [] : [];
      const nameOf = (id: string) => { const student = this.findStudent(id); return `${student.firstName} ${student.lastName}`; };
      const className = (id: string) => this.state.classGroups.find((classGroup) => classGroup.id === id)?.displayName.split(' – ')[0] ?? '';
      const named = findClassIn(question, this.state.classGroups);
      switch (intent.kind) {
        case 'refuse': log(null, 'refused'); return { text: intent.reason, lines: [] };
        case 'help': log(null, 'answered'); return { text: 'I can tell you who is absent today, fee balances, timetables and class sizes, and draft a fee reminder for you to confirm. I only see what your role can see.', lines: [] };
        case 'unknown': log(null, 'unknown'); return { text: 'I can’t answer that yet. Try asking who is absent today, about fees, a timetable or class sizes.', lines: [] };
        case 'absent_today': {
          if (!can(persona, 'attendance.view')) return no('attendance.absent_today');
          const classes = persona.role === 'teacher' ? (persona.teaches ?? []).filter((teachingAssignment) => teachingAssignment.kind === 'class_teacher').map((teachingAssignment) => teachingAssignment.classGroupId) : this.state.classGroups.filter((classGroup) => !persona.campusId || classGroup.campusId === persona.campusId).map((classGroup) => classGroup.id);
          const scoped = named && classes.includes(named) ? [named] : classes;
          const absent = this.state.entries.filter((entry) => entry.date === DEMO_TODAY && entry.status === 'absent' && scoped.includes(entry.classGroupId));
          const notTaken = scoped.filter((classGroupId) => !this.state.sessions.some((session) => session.classGroupId === classGroupId && session.date === DEMO_TODAY));
          log('attendance.absent_today', 'answered');
          return { text: absent.length ? `${absent.length} absent today${scoped.length === 1 ? ` in ${className(scoped[0]!)}` : ''}:` : 'Nobody is marked absent today in the registers taken so far.', lines: [...absent.map((attendanceEntry) => `${nameOf(attendanceEntry.studentId)} · ${className(attendanceEntry.classGroupId)}`), ...(notTaken.length ? [`Register not yet taken: ${notTaken.map(className).join(', ')}`] : [])] };
        }
        case 'fees_outstanding': {
          if (persona.role === 'parent') {
            log('fees.my_children', 'answered');
            return { text: 'Your children’s balances this term:', lines: kids.map((id) => `${nameOf(id)}: ${formatNaira(Math.max(0, balanceOf(this.state.ledger.filter((ledgerEntry) => ledgerEntry.studentId === id))))} outstanding`) };
          }
          if (!can(persona, 'fees.view_school')) return no('fees.school');
          const activeStudents = this.state.students.filter((student) => student.status === 'active' && (!persona.campusId || student.campusId === persona.campusId) && (!named || student.classGroupId === named));
          const total = activeStudents.reduce((runningTotal, student) => runningTotal + Math.max(0, balanceOf(this.state.ledger.filter((ledgerEntry) => ledgerEntry.studentId === student.id))), 0);
          const owing = activeStudents.filter((student) => balanceOf(this.state.ledger.filter((ledgerEntry) => ledgerEntry.studentId === student.id)) > 0).length;
          log('fees.school', 'answered');
          return { text: `${formatNaira(total)} outstanding${named ? ` in ${className(named)}` : ''} across ${owing} student${owing === 1 ? '' : 's'}.`, lines: ['Details, by student, are on the Fees page.'] };
        }
        case 'timetable': {
          const dayOfWeek = (new Date(`${DEMO_TODAY}T12:00:00Z`).getUTCDay() || 7) + (intent.day === 'tomorrow' ? 1 : 0);
          if (dayOfWeek > 5) { log('timetable.day', 'answered'); return { text: `No lessons ${intent.day}: it’s the weekend.`, lines: [] }; }
          const formatSlots = (slots: TimetableSlot[], withClass: boolean) => [...slots].sort((first, second) => first.period - second.period).map((slot) => `Period ${slot.period}: ${slot.subject}${withClass ? ` · ${className(slot.classGroupId)}` : ''}`);
          if (persona.role === 'parent') {
            const child = kids.find((id) => question.toLowerCase().includes(this.findStudent(id).firstName.toLowerCase())) ?? kids[0];
            if (!child) return no('timetable.child');
            const childClassGroupId = this.findStudent(child).classGroupId;
            log('timetable.child', 'answered');
            return { text: `${this.findStudent(child).firstName}’s lessons ${intent.day} (${className(childClassGroupId)}):`, lines: formatSlots(this.state.timetable.filter((timetableSlot) => timetableSlot.classGroupId === childClassGroupId && timetableSlot.day === dayOfWeek), false) };
          }
          if (named) { log('timetable.class', 'answered'); return { text: `${className(named)} ${intent.day}:`, lines: formatSlots(this.state.timetable.filter((timetableSlot) => timetableSlot.classGroupId === named && timetableSlot.day === dayOfWeek), false) }; }
          if (!persona.staffId) return no('timetable.mine');
          const mineSlots = this.state.timetable.filter((timetableSlot) => timetableSlot.staffId === persona.staffId && timetableSlot.day === dayOfWeek);
          log('timetable.mine', 'answered');
          return { text: mineSlots.length ? `Your lessons ${intent.day}:` : `You have no lessons ${intent.day}.`, lines: formatSlots(mineSlots, true) };
        }
        case 'class_size': {
          if (!can(persona, 'students.view')) return no('classes.size');
          if (!named) { log('classes.size', 'answered'); return { text: 'Which class? For example: “How many pupils are in JSS 2A?”', lines: [] }; }
          const classSize = this.state.students.filter((student) => student.status === 'active' && student.classGroupId === named).length;
          log('classes.size', 'answered');
          return { text: `${className(named)} has ${classSize} pupils.`, lines: [] };
        }
        case 'fee_reminder': {
          if (!can(persona, 'fees.view_school') || !can(persona, 'announcement.publish')) return no('fees.reminder');
          if (!named) { log('fees.reminder', 'answered'); return { text: 'Which class should get the reminder? For example: “Send a fee reminder to parents in JSS 2A.”', lines: [] }; }
          const owing = this.state.students.filter((student) => student.classGroupId === named && student.status === 'active' && balanceOf(this.state.ledger.filter((ledgerEntry) => ledgerEntry.studentId === student.id)) > 0).length;
          const actionId = this.nextId('act');
          const input: NewAnnouncement = { title: `${className(named)}: fees reminder`, body: `Dear parents, a reminder that First Term fees are due. You can see your child’s balance and pay by bank transfer in the Nurtura app. Thank you.`, category: 'fees', audience: { type: 'class', classGroupId: named } };
          this.pendingActions.set(actionId, { personaId: persona.id, staffId: persona.staffId ?? persona.id, input });
          log('fees.reminder', 'awaiting_confirmation');
          return { text: `I’ve drafted a fees reminder to all parents in ${className(named)} (${owing} families currently owe). Nothing is sent until you confirm.`, lines: [`“${input.body}”`], confirm: { actionId, summary: `Send to parents of ${className(named)}` } };
        }
      }
    });
    this.emit();
    return reply as { text: string; lines: string[]; confirm?: { actionId: string; summary: string } };
  };

  confirmAssistantAction = async (actionId: string, personaId: string, confirm: boolean) => {
    const pendingAction = this.pendingActions.get(actionId);
    if (!pendingAction || pendingAction.personaId !== personaId) throw new ApiError('This action has expired. Ask again.');
    this.pendingActions.delete(actionId);
    this.state.assistantAudit.push({ at: new Date().toISOString(), personaId, question: pendingAction.input.title, tool: 'fees.reminder', outcome: confirm ? 'confirmed' : 'cancelled' });
    if (confirm) return this.publishAnnouncement(pendingAction.input, pendingAction.staffId);
    this.emit();
    return null;
  };

  assistantAudit = () => this.respond(() => [...this.state.assistantAudit].reverse());

  // Library and inventory (M20) -----------------------------------------------------------------------------

  library = (campusId: string | null) =>
    this.respond(() => {
      const books = this.state.books.filter((book) => !campusId || book.campusId === campusId);
      return books.map((book) => ({ ...book, available: available(book.copies, this.state.loans.filter((loan) => loan.bookId === book.id)) }));
    });

  loans = (campusId: string | null) =>
    this.respond(() => this.state.loans.filter((loan) => !campusId || this.state.books.find((book) => book.id === loan.bookId)?.campusId === campusId).sort((first, second) => second.issuedOn.localeCompare(first.issuedOn)));

  issueBook = async (bookId: string, borrower: Loan['borrower'], by: string) => {
    await this.respond(() => {
      const book = this.state.books.find((candidate) => candidate.id === bookId);
      if (!book) throw new ApiError('Book not found');
      if (available(book.copies, this.state.loans.filter((loan) => loan.bookId === bookId)) < 1) throw new ApiError('No copies on the shelf.');
      const mine = this.state.loans.filter((loan) => loan.borrower.kind === borrower.kind && loan.borrower.id === borrower.id && isActive(loan));
      if (mine.some((loan) => isLoanOverdue(loan, DEMO_TODAY))) throw new ApiError('This borrower has an overdue book. Return it first.');
      if (borrower.kind === 'student') {
        const student = this.findStudent(borrower.id);
        if (student.campusId !== book.campusId) throw new ApiError('Borrow from your own campus library.');
        if (mine.length >= MAX_STUDENT_LOANS) throw new ApiError(`Students can borrow up to ${MAX_STUDENT_LOANS} books at a time.`);
      }
      if (mine.some((loan) => loan.bookId === bookId)) throw new ApiError('Already borrowing a copy of this book.');
      this.state.loans.push({ id: this.nextId('ln'), bookId, borrower, issuedOn: DEMO_TODAY, dueOn: dueFrom(DEMO_TODAY), issuedBy: by });
    });
    this.emit();
  };

  returnBook = async (loanId: string) => {
    await this.respond(() => {
      const loan = this.state.loans.find((candidate) => candidate.id === loanId);
      if (!loan || !isActive(loan)) throw new ApiError('This book is not on loan.');
      loan.returnedOn = DEMO_TODAY;
    });
    this.emit();
  };

  addBook = async (input: Omit<Book, 'id'>) => {
    await this.respond(() => {
      if (input.title.trim().length < 2 || input.author.trim().length < 2) throw new ApiError('Enter the title and author.');
      if (!/^(97[89])?\d{9}[\dX]$/.test(input.isbn.replace(/[-\s]/g, ''))) throw new ApiError('Enter a valid ISBN (10 or 13 digits).');
      if (!Number.isInteger(input.copies) || input.copies < 1) throw new ApiError('Enter the number of copies.');
      this.state.books.push({ ...input, title: input.title.trim(), author: input.author.trim(), isbn: input.isbn.replace(/[-\s]/g, ''), id: this.nextId('bk') });
    });
    this.emit();
  };

  inventory = (campusId: string | null) => this.respond(() => this.state.inventory.filter((inventoryItem) => !campusId || inventoryItem.campusId === campusId));
  stockMovements = (itemId: string) => this.respond(() => this.state.stockMovements.filter((stockMovement) => stockMovement.itemId === itemId).sort((first, second) => second.at.localeCompare(first.at)));

  moveStock = async (itemId: string, kind: 'in' | 'out', quantity: number, note: string, by: string) => {
    await this.respond(() => {
      const item = this.state.inventory.find((inventoryItem) => inventoryItem.id === itemId);
      if (!item) throw new ApiError('Item not found');
      if (!Number.isInteger(quantity) || quantity < 1) throw new ApiError('Enter a whole number greater than zero.');
      if (kind === 'out' && quantity > item.quantity) throw new ApiError(`Only ${item.quantity} ${item.unit} in stock.`);
      if (note.trim().length < 3) throw new ApiError(kind === 'out' ? 'Say who it is for.' : 'Record the delivery or supplier.');
      item.quantity += kind === 'in' ? quantity : -quantity;
      this.state.stockMovements.push({ id: this.nextId('mv'), itemId, kind, quantity, note: note.trim(), by, at: new Date().toISOString() });
    });
    this.emit();
  };

  // Transport (M21) ---------------------------------------------------------------------------------------

  transport = (campusId: string | null) =>
    this.respond(() =>
      this.state.routes
        .filter((route) => !campusId || route.campusId === campusId)
        .map((route) => ({ ...route, riders: this.state.riders.filter((rider) => rider.routeId === route.id), trips: this.state.tripLogs.filter((tripLog) => tripLog.routeId === route.id && tripLog.date === DEMO_TODAY) })),
    );

  assignRider = async (studentId: string, routeId: string, stop: string) => {
    await this.respond(() => {
      const route = this.state.routes.find((candidate) => candidate.id === routeId);
      if (!route) throw new ApiError('Route not found');
      if (this.findStudent(studentId).campusId !== route.campusId) throw new ApiError('Choose a route for the child’s campus.');
      if (!route.stops.some((routeStop) => routeStop.name === stop)) throw new ApiError('Choose a stop on this route.');
      const others = this.state.riders.filter((rider) => rider.studentId !== studentId);
      if (others.filter((other) => other.routeId === routeId).length >= route.capacity) throw new ApiError(`${route.vehicle.split(' (')[0]} is full (${route.capacity} seats).`);
      this.state.riders = [...others, { studentId, routeId, stop }];
    });
    this.emit();
  };

  removeRider = async (studentId: string) => {
    await this.respond(() => { this.state.riders = this.state.riders.filter((rider) => rider.studentId !== studentId); });
    this.emit();
  };

  /** The driver's or escort's log for one leg. Parents of every rider are told the status. */
  recordTrip = async (routeId: string, leg: TripLog['leg'], entries: { studentId: string; status: TripStatus }[], by: string) => {
    const notified = await this.respond(() => {
      const riders = this.state.riders.filter((rider) => rider.routeId === routeId);
      if (this.state.tripLogs.some((tripLog) => tripLog.routeId === routeId && tripLog.date === DEMO_TODAY && tripLog.leg === leg)) throw new ApiError(`Today’s ${leg} trip is already recorded.`);
      if (entries.length !== riders.length || !riders.every((rider) => entries.some((entry) => entry.studentId === rider.studentId))) throw new ApiError('Mark every rider on the route.');
      const allowed: TripStatus[] = leg === 'morning' ? ['boarded', 'not_boarded'] : ['dropped_off', 'not_boarded'];
      if (entries.some((entry) => !allowed.includes(entry.status))) throw new ApiError(leg === 'morning' ? 'Mark each rider boarded or not boarded.' : 'Mark each rider dropped off, or not on the bus (for example, collected by a parent).');
      const at = new Date().toISOString();
      const parents = new Set(entries.flatMap((entry) => this.state.guardians.filter((guardian) => guardian.studentIds.includes(entry.studentId)).map((guardian) => guardian.id)));
      this.state.tripLogs.push({ id: this.nextId('trip'), routeId, date: DEMO_TODAY, leg, entries: entries.map((entry) => ({ ...entry, at })), recordedBy: by, parentsNotified: parents.size });
      return parents.size;
    });
    this.emit();
    return notified;
  };

  /** Parents: each child's route, stop, times and today's trips. */
  childTransport = (guardianId: string) =>
    this.respond(() =>
      (this.state.guardians.find((guardian) => guardian.id === guardianId)?.studentIds ?? []).flatMap((id) => {
        const rider = this.state.riders.find((candidate) => candidate.studentId === id);
        if (!rider) return [];
        const route = this.state.routes.find((candidate) => candidate.id === rider.routeId)!;
        return [{ studentId: id, route: { name: route.name, vehicle: route.vehicle, driver: this.state.staff.find((staffMember) => staffMember.id === route.driverId)?.fullName ?? '' }, stop: route.stops.find((stop) => stop.name === rider.stop)!, today: this.state.tripLogs.filter((tripLog) => tripLog.routeId === route.id && tripLog.date === DEMO_TODAY).map((tripLog) => ({ leg: tripLog.leg, entry: tripLog.entries.find((entry) => entry.studentId === id) })) }];
      }),
    );

  // Cross-campus operations (M22) ---------------------------------------------------------------------------

  campusOverview = () =>
    this.respond(() =>
      this.state.school.campuses.map((campus) => ({
        ...campus,
        students: this.state.students.filter((student) => student.status === 'active' && student.campusId === campus.id).length,
        staff: this.state.staff.filter((staffMember) => staffMember.employmentStatus !== 'ended' && (staffMember.campusId === campus.id || staffMember.alsoAt?.includes(campus.id))).length,
        classes: this.state.classGroups.filter((classGroup) => classGroup.campusId === campus.id).length,
        head: this.state.staff.find((staffMember) => staffMember.role === 'Principal' && staffMember.campusId === campus.id)?.fullName ?? '—',
        sections: [...new Set(this.state.classGroups.filter((classGroup) => classGroup.campusId === campus.id).map((classGroup) => classGroup.section))],
      })),
    );

  /**
   * Moves a student to a class on another campus. Same record, Student ID, fees ledger and history; the
   * campus-specific arrangements (bus seat, boarding house) end and the move is recorded.
   */
  moveStudentCampus = async (studentId: string, classGroupId: string, reason: string, by: string) => {
    await this.respond(() => {
      if (this.state.staff.find((staffMember) => staffMember.id === by)?.role !== 'Proprietor') throw new ApiError('Only the proprietor moves students between campuses.');
      const student = this.findStudent(studentId);
      if (student.status !== 'active') throw new ApiError('Only a current student can move campus.');
      const target = this.state.classGroups.find((classGroup) => classGroup.id === classGroupId);
      if (!target) throw new ApiError('Class not found');
      if (target.campusId === student.campusId) throw new ApiError('Choose a class on a different campus. To change class on the same campus, use Classes.');
      if (reason.trim().length < 5) throw new ApiError('Record the reason for the move.');
      const fromClass = student.classGroupId;
      student.campusHistory = [...(student.campusHistory ?? []), { from: student.campusId, to: target.campusId, fromClass, toClass: classGroupId, on: DEMO_TODAY, reason: reason.trim(), by }];
      Object.assign(student, { campusId: target.campusId, classGroupId });
      this.state.riders = this.state.riders.filter((rider) => rider.studentId !== studentId);
      for (const house of this.state.houses) house.studentIds = house.studentIds.filter((memberId) => memberId !== studentId);
    });
    this.emit();
  };

  campusMoves = () =>
    this.respond(() => this.state.students.flatMap((student) => (student.campusHistory ?? []).map((move) => ({ studentId: student.id, name: `${student.firstName} ${student.lastName}`, ...move }))).sort((first, second) => second.on.localeCompare(first.on)));

  setStaffCampuses = async (staffId: string, alsoAt: string[]) => {
    await this.respond(() => {
      const staffMember = this.state.staff.find((candidate) => candidate.id === staffId);
      if (!staffMember) throw new ApiError('Staff member not found');
      if (alsoAt.includes(staffMember.campusId)) throw new ApiError('That is already their home campus.');
      if (alsoAt.some((alsoAtCampusId) => !this.state.school.campuses.some((campus) => campus.id === alsoAtCampusId))) throw new ApiError('Unknown campus.');
      staffMember.alsoAt = alsoAt;
    });
    this.emit();
  };

  // Local-network CBT (M23) ---------------------------------------------------------------------------------

  hallServers = (campusId: string | null) => this.respond(() => this.state.hallServers.filter((hallServer) => !campusId || hallServer.campusId === campusId).map((hallServer) => ({ ...hallServer, readiness: localReadiness(hallServer, this.examNow()) })));

  /** Re-measures the hall server's clock against the reference time (NTP). */
  syncHallClock = async (serverId: string) => {
    await this.respond(() => {
      const hallServer = this.state.hallServers.find((candidate) => candidate.id === serverId);
      if (!hallServer) throw new ApiError('Server not found');
      if (hallServer.internet === 'offline') throw new ApiError('No internet: the clock can’t be checked against the reference time.');
      hallServer.clockOffsetMs = 120;
    });
    this.emit();
  };

  setHallInternet = async (serverId: string, online: boolean) => {
    await this.respond(() => {
      const hallServer = this.state.hallServers.find((candidate) => candidate.id === serverId);
      if (!hallServer) throw new ApiError('Server not found');
      hallServer.internet = online ? 'online' : 'offline';
    });
    this.emit();
  };

  /** Uploads results of closed local sittings and downloads upcoming papers and candidate lists. */
  syncHallServer = async (serverId: string) => {
    const uploaded = await this.respond(() => {
      this.tickExams();
      const hallServer = this.state.hallServers.find((candidate) => candidate.id === serverId);
      if (!hallServer) throw new ApiError('Server not found');
      if (hallServer.internet === 'offline') throw new ApiError('No internet. The hall server keeps everything safely and uploads when the connection returns.');
      const now = new Date(this.examNow()).toISOString();
      hallServer.lastSyncAt = now;
      let syncedCount = 0;
      for (const sitting of this.state.sittings.filter((candidate) => candidate.mode === 'local' && candidate.campusId === hallServer.campusId && !candidate.syncedAt && sittingClosed(candidate, this.examNow()))) {
        sitting.syncedAt = now;
        this.audit(sitting.id, 'system', 'sitting.synced', `Results uploaded from ${hallServer.name}`);
        syncedCount += 1;
      }
      return syncedCount;
    });
    this.emit();
    return uploaded;
  };

  /** Choose where a sitting runs, before it opens. Local needs a ready hall server. */
  setSittingMode = async (sittingId: string, mode: 'cloud' | 'local', by: string) => {
    await this.respond(() => {
      const { sitting } = this.paperOf(sittingId);
      if (this.examNow() >= Date.parse(sitting.scheduledStart)) throw new ApiError('A sitting can’t change where it runs once it has opened.');
      if (mode === 'local') {
        const hallServer = this.state.hallServers.find((candidate) => candidate.campusId === sitting.campusId);
        if (!hallServer) throw new ApiError('This campus has no exam-hall server.');
        const ready = localReadiness(hallServer, this.examNow());
        if (!ready.ok) throw new ApiError(`The hall server isn’t ready: ${ready.reason}.`);
      }
      sitting.mode = mode;
      this.audit(sittingId, by, 'sitting.mode', mode === 'local' ? 'Runs on the exam-hall server' : 'Runs in the cloud');
    });
    this.emit();
  };

  // Accounting, bank matching, improvement plans and regional cells (M24) -----------------------------------------

  /** Double-entry journal for an accounting package, for a date range. Balanced by construction. */
  accountingJournal = (from: string, to: string) => this.respond(() => journalFor(this.state.ledger.filter((ledgerEntry) => ledgerEntry.date >= from && ledgerEntry.date <= to)));

  /** Matches pasted bank-statement lines to parents' payment evidence. Matching never confirms on its own. */
  matchBankStatement = (text: string) =>
    this.respond(() => {
      const { lines, errors } = parseStatement(text);
      const matches = matchStatement(lines, this.state.evidence).map((match) => {
        const paymentEvidence = match.evidenceId ? this.state.evidence.find((candidate) => candidate.id === match.evidenceId)! : null;
        return { ...match, evidence: paymentEvidence ? { payerName: paymentEvidence.payerName, bankReference: paymentEvidence.bankReference, student: (() => { const student = this.findStudent(paymentEvidence.studentId); return `${student.firstName} ${student.lastName}`; })(), status: paymentEvidence.status } : null };
      });
      return { matches, errors };
    });

  /** A sample statement built from current evidence, so the demo has something realistic to paste. */
  sampleStatement = () =>
    this.respond(() => {
      const submittedEvidence = this.state.evidence.filter((paymentEvidence) => paymentEvidence.status === 'submitted');
      const rows = submittedEvidence.map((paymentEvidence, index) => `${paymentEvidence.paidOn},${(paymentEvidence.amountKobo / 100).toFixed(2)},${index % 2 ? `TRANSFER FROM ${paymentEvidence.payerName.toUpperCase()}` : `NIP/${paymentEvidence.bankReference}/${paymentEvidence.payerName.toUpperCase()}`}`);
      return ['date,amount,narration', ...rows, `${DEMO_TODAY},-15000.00,POS PURCHASE STATIONERY`, `${DEMO_TODAY},250000.00,TRANSFER FROM UNKNOWN SENDER`].join('\n');
    });

  improvementPlans = () =>
    this.respond(() => {
      const current = this.currentMeasures(null);
      return this.state.improvementPlans.map((improvementPlan) => ({ ...improvementPlan, goals: improvementPlan.goals.map((goal) => ({ ...goal, current: current[goal.measure] })) }));
    });

  private currentMeasures(campusId: string | null): Record<PlanMeasure, number> {
    const activeStudents = this.state.students.filter((student) => student.status === 'active' && (!campusId || student.campusId === campusId));
    const ids = new Set(activeStudents.map((student) => student.id));
    const entries = this.state.entries.filter((entry) => ids.has(entry.studentId));
    const ledger = this.state.ledger.filter((ledgerEntry) => ids.has(ledgerEntry.studentId));
    const invoiced = ledger.filter((ledgerEntry) => ledgerEntry.kind === 'invoice').reduce((total, ledgerEntry) => total + ledgerEntry.amountKobo, 0);
    const outstanding = activeStudents.reduce((total, student) => total + Math.max(0, balanceOf(ledger.filter((ledgerEntry) => ledgerEntry.studentId === student.id))), 0);
    return {
      attendance: attendanceRate(entries) ?? 0,
      ca_average: caAverage(this.state.scores.filter((score) => ids.has(score.studentId))) ?? 0,
      fees_collected: invoiced ? Math.round((1 - outstanding / invoiced) * 1000) / 10 : 0,
    };
  }

  toggleAction = async (planId: string, goalId: string, actionId: string) => {
    await this.respond(() => {
      const action = this.state.improvementPlans.find((improvementPlan) => improvementPlan.id === planId)?.goals.find((goal) => goal.id === goalId)?.actions.find((candidate) => candidate.id === actionId);
      if (!action) throw new ApiError('Action not found');
      action.done = !action.done;
    });
    this.emit();
  };

  addPlanAction = async (planId: string, goalId: string, input: { text: string; owner: string; due: string }) => {
    await this.respond(() => {
      const goal = this.state.improvementPlans.find((improvementPlan) => improvementPlan.id === planId)?.goals.find((candidate) => candidate.id === goalId);
      if (!goal) throw new ApiError('Goal not found');
      if (input.text.trim().length < 5) throw new ApiError('Describe the action.');
      goal.actions.push({ id: this.nextId('act'), text: input.text.trim(), owner: input.owner, due: input.due, done: false });
    });
    this.emit();
  };

  /** Medians are shown only after opting in, and only for cells big enough to keep schools anonymous. */
  regionalCell = () =>
    this.respond(() => {
      const cell = this.state.regionalCells[0]!;
      const visible = cell.optedIn && cell.schools >= MIN_CELL_SIZE;
      return { id: cell.id, name: cell.name, schools: cell.schools, optedIn: cell.optedIn, medians: visible ? cell.medians : null, ours: this.currentMeasures(null) };
    });

  setCellOptIn = async (on: boolean, by: string) => {
    await this.respond(() => {
      if (this.state.staff.find((staffMember) => staffMember.id === by)?.role !== 'Proprietor') throw new ApiError('Only the proprietor decides whether the school shares benchmarks.');
      this.state.regionalCells[0]!.optedIn = on;
    });
    this.emit();
  };

  teaching = () => this.respond(() => this.state.teaching);

  scores = (classGroupId: string, subject: string) =>
    this.respond(() => this.state.scores.filter((score) => score.classGroupId === classGroupId && score.subject === subject));

  saveScores = async (classGroupId: string, subject: string, rows: Array<Pick<ScoreRow, 'studentId' | 'ca1' | 'ca2' | 'exam'>>, actorId: string) => {
    await this.respond(() => {
      const setup = this.state.school.assessment;
      const examOpen = DEMO_TODAY >= setup.examWindow.startsOn;
      for (const row of rows) {
        for (const component of setup.components) {
          const score = row[component.key];
          if (score !== null && (score < 0 || score > component.max)) throw new ApiError(`${component.label} scores must be between 0 and ${component.max}.`);
        }
        if (row.exam !== null && !examOpen) throw new ApiError('Exam scores can be entered once the examinations begin.');
        const target = this.state.scores.find((score) => score.classGroupId === classGroupId && score.subject === subject && score.studentId === row.studentId);
        if (!target) throw new ApiError('Student is not in this class.');
        Object.assign(target, { ca1: row.ca1, ca2: row.ca2, exam: row.exam, updatedBy: actorId, updatedAt: new Date().toISOString() });
      }
    });
    this.emit();
  };

  resultsProgress = (campusId: string | null) =>
    this.respond((): ResultsProgress[] =>
      this.state.classGroups
        .filter((classGroup) => !campusId || classGroup.campusId === campusId)
        .flatMap((classGroup) =>
          classGroup.subjects.map((subject) => {
            const rows = this.state.scores.filter((score) => score.classGroupId === classGroup.id && score.subject === subject);
            return {
              classGroupId: classGroup.id,
              subject,
              students: rows.length,
              ca1: rows.filter((row) => row.ca1 !== null).length,
              ca2: rows.filter((row) => row.ca2 !== null).length,
              exam: rows.filter((row) => row.exam !== null).length,
              teacherId: this.state.teaching.find((teachingAssignment) => teachingAssignment.classGroupId === classGroup.id && teachingAssignment.subject === subject)?.staffId ?? '',
            };
          }),
        ),
    );

  reportCards = (studentId: string) =>
    this.respond(() => this.state.reportCards.filter((reportCard) => reportCard.studentId === studentId).sort((first, second) => second.publishedAt.localeCompare(first.publishedAt)));

  // School settings (M3) ------------------------------------------------------------------------------

  updateClassGroup = async (id: string, patch: { displayName?: string; houseLabel?: string; classTeacherId?: string }, actorId: string) => {
    await this.respond(() => {
      const classGroup = this.state.classGroups.find((candidate) => candidate.id === id);
      if (!classGroup) throw new ApiError('Class not found');
      if (patch.displayName !== undefined && patch.displayName.trim().length < 2) throw new ApiError('Give the class a name.');
      if (patch.classTeacherId && patch.classTeacherId !== classGroup.classTeacherId) {
        // The class (form) teacher is a teaching assignment: move it, keeping subject assignments as they are.
        // Only the old lead's row moves; assistant class teachers stay, and the new lead isn't listed twice.
        const leaving = [classGroup.classTeacherId, patch.classTeacherId];
        this.state.teaching = this.state.teaching.filter((teachingAssignment) => !(teachingAssignment.classGroupId === id && teachingAssignment.kind === 'class_teacher' && leaving.includes(teachingAssignment.staffId)));
        this.state.teaching.push({ staffId: patch.classTeacherId, classGroupId: id, kind: 'class_teacher', subject: null });
        classGroup.classTeacherId = patch.classTeacherId;
      }
      if (patch.displayName !== undefined) classGroup.displayName = patch.displayName.trim();
      void actorId;
    });
    this.emit();
  };

  /** Assistant class teachers: extra form-teacher rows next to the lead (who alone signs the report-card comment). */
  setAssistantClassTeachers = async (classGroupId: string, staffIds: string[], actorId: string) => {
    await this.respond(() => {
      const classGroup = this.state.classGroups.find((candidate) => candidate.id === classGroupId);
      if (!classGroup) throw new ApiError('Class not found');
      if (!classGroup.classTeacherId) throw new ApiError('Choose the lead class teacher first.');
      const ids = [...new Set(staffIds)];
      if (ids.includes(classGroup.classTeacherId)) throw new ApiError('The lead class teacher cannot also be an assistant.');
      for (const id of ids) {
        const staffMember = this.state.staff.find((candidate) => candidate.id === id);
        if (!staffMember || staffMember.employmentStatus !== 'active') throw new ApiError('Choose current staff only.');
        if (staffMember.campusId !== classGroup.campusId && !staffMember.alsoAt?.includes(classGroup.campusId)) throw new ApiError(`${staffMember.fullName} does not work on this class's campus.`);
      }
      this.state.teaching = this.state.teaching.filter((teachingAssignment) => !(teachingAssignment.classGroupId === classGroupId && teachingAssignment.kind === 'class_teacher' && teachingAssignment.staffId !== classGroup.classTeacherId));
      for (const staffId of ids) this.state.teaching.push({ staffId, classGroupId, kind: 'class_teacher', subject: null });
      void actorId;
    });
    this.emit();
  };

  addClassGroup = async (input: { campusId: string; level: string; arm: string; houseLabel: string; stream?: SeniorStream }) => {
    const created = await this.respond(() => {
      const arm = input.arm.trim().toUpperCase();
      if (!/^[A-Z0-9]{1,3}$/.test(arm)) throw new ApiError('Use a short arm such as A, B or C.');
      const section = sectionOfLevel(input.level);
      const stream = section === 'Senior Secondary' ? input.stream : undefined;
      if (section === 'Senior Secondary' && !stream) throw new ApiError('Choose the class stream: Science, Arts or Commercial.');
      const base = classLabel(input.level, arm);
      if (this.state.classGroups.some((classGroup) => classGroup.level === input.level && classGroup.arm === arm)) throw new ApiError(`${base} already exists this session.`);
      const newClassGroup: ClassGroup = {
        id: this.nextId('cg'), campusId: input.campusId, section, level: input.level, arm, ...(stream ? { stream } : {}),
        displayName: input.houseLabel.trim() ? `${base} – ${input.houseLabel.trim()}` : base, classTeacherId: '', subjects: subjectsFor(input.level, stream),
      };
      this.state.classGroups.push(newClassGroup);
      return newClassGroup;
    });
    this.emit();
    return created;
  };

  setSubjectTeacher = async (classGroupId: string, subject: string, staffId: string) => {
    await this.respond(() => {
      this.state.teaching = this.state.teaching.filter((teachingAssignment) => !(teachingAssignment.classGroupId === classGroupId && teachingAssignment.subject === subject));
      if (staffId) this.state.teaching.push({ staffId, classGroupId, kind: 'subject_teacher', subject });
    });
    this.emit();
  };

  updateTerms = async (terms: AcademicSession['terms']) => {
    await this.respond(() => {
      for (const term of terms) {
        if (!(term.startsOn < term.endsOn)) throw new ApiError(`${term.name}: the term must end after it starts.`);
        if (!(term.midTermBreak.startsOn >= term.startsOn && term.midTermBreak.endsOn <= term.endsOn && term.midTermBreak.startsOn <= term.midTermBreak.endsOn)) {
          throw new ApiError(`${term.name}: the mid-term break must fall inside the term.`);
        }
      }
      for (let index = 1; index < terms.length; index++) if (!(terms[index]!.startsOn > terms[index - 1]!.endsOn)) throw new ApiError(`${terms[index]!.name} must start after ${terms[index - 1]!.name} ends.`);
      const session = this.state.school.session;
      session.terms = terms;
      session.startsOn = terms[0].startsOn;
      session.endsOn = terms[2].endsOn;
    });
    this.emit();
  };

  updateAssessment = async (components: AssessmentComponent[], bands: GradeBand[]) => {
    await this.respond(() => {
      const total = components.reduce((runningTotal, component) => runningTotal + component.max, 0);
      if (total !== 100) throw new ApiError(`Assessment components must add up to 100 (now ${total}).`);
      const sorted = [...bands].sort((first, second) => second.min - first.min);
      if (sorted.at(-1)?.min !== 0) throw new ApiError('The lowest grade band must start at 0.');
      if (new Set(bands.map((band) => band.min)).size !== bands.length) throw new ApiError('Each grade band needs a different minimum score.');
      if (bands.some((band) => !band.grade.trim() || !band.remark.trim())) throw new ApiError('Every band needs a grade and a remark.');
      if (bands.some((band) => /\b(dull|stupid|useless|lazy|failure)\b/i.test(band.remark))) throw new ApiError('Remarks must be constructive (PRD §4.10).');
      this.state.school.assessment = { ...this.state.school.assessment, components, bands: sorted };
    });
    this.emit();
  };

  // Adult-student accounts (M9): no account or credential ever exists for anyone under 18 ----------------

  private age = (studentId: string) => ageOn(this.findStudent(studentId).dateOfBirth, DEMO_TODAY);

  studentAccounts = () => this.respond(() => this.state.accounts);

  /** 18+, actively enrolled, and no active or pending account. */
  eligibleStudents = (campusId: string | null) =>
    this.respond(() =>
      this.state.students
        .filter((student) => student.status === 'active' && (!campusId || student.campusId === campusId) && ageOn(student.dateOfBirth, DEMO_TODAY) >= 18)
        .filter((student) => !this.state.accounts.some((account) => account.studentId === student.id && account.status !== 'suspended')),
    );

  verifyDob = async (studentId: string, method: string, actorId: string) => {
    await this.respond(() => {
      if (method.trim().length < 5) throw new ApiError('Say how the date of birth was verified.');
      this.findStudent(studentId).dobVerified = { method: method.trim(), by: actorId, at: new Date().toISOString() };
    });
    this.emit();
  };

  /** Starts activation for one or many students; each gets an individual one-time code. */
  activateAccounts = async (studentIds: string[], deliveryMethod: DeliveryMethod, actorId: string) => {
    const result = await this.respond(() => {
      if (studentIds.length === 0) throw new ApiError('Choose at least one student.');
      const batchId = studentIds.length > 1 ? this.nextId('batch') : undefined;
      const refused: string[] = [];
      const started: string[] = [];
      for (const id of studentIds) {
        const student = this.findStudent(id);
        if (student.status !== 'active' || this.age(id) < 18 || !student.dobVerified) { refused.push(`${student.firstName} ${student.lastName}`); continue; }
        let studentAccount = this.state.accounts.find((account) => account.studentId === id);
        if (studentAccount?.status === 'active') { refused.push(`${student.firstName} ${student.lastName}`); continue; }
        if (!studentAccount) {
          studentAccount = { studentId: id, loginId: student.nurturaId, status: 'pending_activation', activations: [] };
          this.state.accounts.push(studentAccount);
        }
        for (const old of studentAccount.activations) if (!old.redeemedAt && !old.revokedAt) old.revokedAt = new Date().toISOString();
        const hours = deliveryMethod === 'in_person' ? 24 : 24 * 7;
        const contact = deliveryMethod === 'guardian' ? this.state.guardians.find((guardian) => guardian.studentIds.includes(id))?.phone : undefined;
        const activation: Activation = {
          id: this.nextId('act'), deliveryMethod, contact, batchId, createdBy: actorId, createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + hours * 3600_000).toISOString(), failedAttempts: 0, codeForDemo: oneTimeCode(),
        };
        studentAccount.activations.push(activation);
        started.push(id);
      }
      return { started, refused };
    });
    this.emit();
    return result;
  };

  /** Shows one student's login ID and code exactly once (in-office delivery). */
  revealActivation = async (studentId: string, actorId: string) => {
    const details = await this.respond(() => {
      const student = this.findStudent(studentId);
      if (this.age(studentId) < 18) throw new ApiError('Accounts are only for students aged 18 and over.');
      const studentAccount = this.state.accounts.find((account) => account.studentId === studentId);
      const pendingActivation = studentAccount?.activations.find((activation) => !activation.redeemedAt && !activation.revokedAt);
      if (!studentAccount || !pendingActivation) throw new ApiError('Start an activation first.');
      if (pendingActivation.deliveryMethod !== 'in_person') throw new ApiError('This code was sent to the student or their parent; it cannot be shown here.');
      if (pendingActivation.revealedAt) throw new ApiError('These details were already shown once. Issue a new code if the student needs them again.');
      pendingActivation.revealedAt = new Date().toISOString();
      pendingActivation.revealedBy = actorId;
      return { name: `${student.firstName} ${student.lastName}`, loginId: studentAccount.loginId, code: pendingActivation.codeForDemo, expiresAt: pendingActivation.expiresAt };
    });
    this.emit();
    return details;
  };

  suspendAccount = async (studentId: string) => {
    await this.respond(() => {
      const studentAccount = this.state.accounts.find((account) => account.studentId === studentId);
      if (!studentAccount) throw new ApiError('No account for this student.');
      studentAccount.status = 'suspended';
    });
    this.emit();
  };

  /** The student's own activation: re-checks age, then sets their own credentials. */
  redeemActivation = async (input: { loginId: string; code: string; password: string; contact: string; confirm18: boolean; acceptTerms: boolean }) => {
    const studentId = await this.respond(() => {
      const studentAccount = this.state.accounts.find((account) => account.loginId.toUpperCase() === input.loginId.trim().toUpperCase());
      const pendingActivation = studentAccount?.activations.find((activation) => !activation.redeemedAt && !activation.revokedAt);
      if (!studentAccount || !pendingActivation) throw new ApiError('That login ID and code do not match an activation. Check them with the school office.');
      if (pendingActivation.failedAttempts >= 5) throw new ApiError('Too many attempts. Ask the school for a new code.');
      if (new Date(pendingActivation.expiresAt) < new Date()) throw new ApiError('This code has expired. Ask the school for a new one.');
      if (pendingActivation.codeForDemo !== input.code.trim().toUpperCase()) {
        pendingActivation.failedAttempts += 1;
        throw new ApiError('That login ID and code do not match an activation. Check them with the school office.');
      }
      // Age re-checked at redemption: nobody under 18 can activate, even holding a valid code.
      if (this.age(studentAccount.studentId) < 18) throw new ApiError('Nurtura accounts are only for people aged 18 and over.');
      if (input.password.length < 10) throw new ApiError('Choose a password of at least 10 characters.');
      if (!/^\S+@\S+\.\S+$/.test(input.contact) && !/^\+?\d{10,14}$/.test(input.contact.replace(/\s/g, ''))) throw new ApiError('Enter your own email address or phone number.');
      if (!input.confirm18 || !input.acceptTerms) throw new ApiError('Confirm you are 18 or older and accept the Terms and Privacy Policy.');
      pendingActivation.redeemedAt = new Date().toISOString();
      studentAccount.status = 'active';
      studentAccount.activatedAt = pendingActivation.redeemedAt;
      studentAccount.contact = input.contact.trim();
      return studentAccount.studentId;
    });
    this.emit();
    return studentId;
  };

  /** Persona for an activated adult student (demo sign-in after activation). */
  adultStudentPersona = (studentId: string): Persona | undefined => {
    const studentAccount = this.state.accounts.find((account) => account.studentId === studentId && account.status === 'active');
    const student = this.state.students.find((candidate) => candidate.id === studentId);
    if (!studentAccount || !student || ageOn(student.dateOfBirth, DEMO_TODAY) < 18) return undefined;
    const classGroup = this.state.classGroups.find((candidate) => candidate.id === student.classGroupId);
    return { id: `p-student-${student.id}`, role: 'adult_student', fullName: `${student.firstName} ${student.lastName}`, title: `Student, ${classGroup?.displayName ?? ''} (adult account)`, campusId: student.campusId, studentId: student.id };
  };

  // Support and subscription (M10) ----------------------------------------------------------------

  tickets = () => this.respond(() => [...this.state.tickets].sort((first, second) => second.createdAt.localeCompare(first.createdAt)));

  createTicket = async (input: Pick<SupportTicket, 'category' | 'severity' | 'title'> & { description: string }, author: { id: string; name: string }) => {
    const supportTicket = await this.respond(() => {
      if (input.title.trim().length < 5 || input.description.trim().length < 10) throw new ApiError('Add a short title and describe what happened.');
      const ticketNumber = 143 + this.state.tickets.filter((ticket) => ticket.id.startsWith('tkt-new')).length;
      const ticket: SupportTicket = {
        id: this.nextId('tkt'), reference: `NUR-2026-${String(ticketNumber).padStart(4, '0')}`, category: input.category, severity: input.severity, title: input.title.trim(),
        status: 'new', createdBy: author.id, createdAt: new Date().toISOString(),
        messages: [{ id: this.nextId('tm'), from: 'school', authorName: author.name, body: input.description.trim(), at: new Date().toISOString() }],
      };
      this.state.tickets.push(ticket);
      return ticket;
    });
    this.emit();
    return supportTicket;
  };

  replyTicket = async (ticketId: string, author: { name: string }, body: string) => {
    await this.respond(() => {
      const ticket = this.state.tickets.find((candidate) => candidate.id === ticketId);
      if (!ticket) throw new ApiError('Ticket not found');
      if (!body.trim()) throw new ApiError('Write a reply first.');
      ticket.messages.push({ id: this.nextId('tm'), from: 'school', authorName: author.name, body: body.trim(), at: new Date().toISOString() });
      if (ticket.status === 'waiting_on_school' || ticket.status === 'resolved') ticket.status = 'in_progress';
    });
    this.emit();
  };

  decideAccess = async (ticketId: string, approve: boolean, actorId: string) => {
    await this.respond(() => {
      const accessRequest = this.state.tickets.find((ticket) => ticket.id === ticketId)?.accessRequest;
      if (!accessRequest || accessRequest.status !== 'pending') throw new ApiError('There is no pending access request.');
      accessRequest.status = approve ? 'approved' : 'declined';
      accessRequest.decidedBy = actorId;
      if (approve) accessRequest.expiresAt = new Date(Date.now() + accessRequest.hours * 3600_000).toISOString();
    });
    this.emit();
  };

  subscription = () =>
    this.respond(() => {
      const currentSubscription: Subscription = this.state.subscription;
      const perCampus = this.state.school.campuses.map((campus) => ({
        campusId: campus.id,
        students: this.state.students.filter((student) => student.status === 'active' && student.campusId === campus.id).length,
        staff: this.state.staff.filter((staffMember) => staffMember.campusId === campus.id).length,
      }));
      return { ...currentSubscription, perCampus };
    });

  // Staff (P0 core) and M11 staff extended ---------------------------------------------------------------

  staffMember = (id: string) =>
    this.respond(() => {
      const staffMember = this.state.staff.find((candidate) => candidate.id === id);
      if (!staffMember) throw new ApiError('Staff member not found');
      return staffMember;
    });

  addStaff = async (input: { fullName: string; role: Staff['role']; title: string; campusId: string; phone: string; email: string; startedOn: string; invite: boolean }) => {
    const created = await this.respond(() => {
      if (input.fullName.trim().split(/\s+/).length < 2) throw new ApiError('Enter the full name (first and last name).');
      if (!/^\+?\d{10,14}$/.test(input.phone.replace(/\s/g, ''))) throw new ApiError('Enter a valid phone number, e.g. +2348031234567.');
      if (input.invite && !input.email.trim() && !input.phone.trim()) throw new ApiError('An invitation needs an email or phone number.');
      const staffMember: Staff = {
        id: this.nextId('stf'), fullName: input.fullName.trim(), role: input.role, title: input.title.trim() || input.role, campusId: input.campusId,
        phone: input.phone.replace(/\s/g, ''), email: input.email.trim() || null, employmentStatus: 'active', startedOn: input.startedOn, hasLogin: false,
      };
      this.state.staff.push(staffMember);
      return staffMember;
    });
    this.emit();
    return created;
  };

  updateStaff = async (id: string, patch: Partial<Pick<Staff, 'title' | 'phone' | 'email' | 'employmentStatus' | 'campusId'>>) => {
    await this.respond(() => {
      const staffMember = this.state.staff.find((candidate) => candidate.id === id);
      if (!staffMember) throw new ApiError('Staff member not found');
      if (patch.employmentStatus === 'ended' && this.state.classGroups.some((classGroup) => classGroup.classTeacherId === id)) {
        throw new ApiError('Assign a new class teacher first: this person is still a class teacher.');
      }
      Object.assign(staffMember, patch);
    });
    this.emit();
  };

  /** Grant or remove a duty such as exam officer. Heads and the proprietor manage staff. */
  setStaffDuty = async (staffId: string, duty: StaffDuty, on: boolean, actorId: string) => {
    await this.respond(() => {
      this.requireStaffMay(actorId, 'staff.manage', 'Only a head or the proprietor can change staff duties.');
      const staffMember = this.state.staff.find((candidate) => candidate.id === staffId);
      if (!staffMember) throw new ApiError('Staff member not found');
      if (on && (!staffMember.hasLogin || staffMember.employmentStatus === 'ended')) throw new ApiError('Only current staff with a Nurtura login can take on this duty.');
      const duties = new Set(staffMember.duties ?? []);
      if (on) duties.add(duty);
      else duties.delete(duty);
      staffMember.duties = [...duties];
    });
    this.emit();
  };

  staffAttendance = (date: string) => this.respond(() => this.state.staffAttendance.filter((staffAttendance) => staffAttendance.date === date));

  staffAttendanceFor = (staffId: string) => this.respond(() => this.state.staffAttendance.filter((staffAttendance) => staffAttendance.staffId === staffId));

  markStaffAttendance = async (staffId: string, date: string, status: StaffAttendanceStatus, actorId: string) => {
    await this.respond(() => {
      const existing = this.state.staffAttendance.find((staffAttendance) => staffAttendance.staffId === staffId && staffAttendance.date === date);
      const signedInAt = status === 'present' || status === 'late' ? new Date().toISOString() : undefined;
      if (existing) Object.assign(existing, { status, signedInAt: existing.signedInAt ?? signedInAt, recordedBy: actorId });
      else this.state.staffAttendance.push({ staffId, date, status, signedInAt, recordedBy: actorId });
    });
    this.emit();
  };

  leaveRequests = (filter: { staffId?: string; campusId?: string | null }) =>
    this.respond(() =>
      this.state.leave
        .filter((leaveRequest) => (!filter.staffId || leaveRequest.staffId === filter.staffId) && (!filter.campusId || this.state.staff.find((staffMember) => staffMember.id === leaveRequest.staffId)?.campusId === filter.campusId))
        .sort((first, second) => second.requestedAt.localeCompare(first.requestedAt)),
    );

  requestLeave = async (input: Pick<LeaveRequest, 'staffId' | 'type' | 'startsOn' | 'endsOn' | 'reason' | 'coverStaffId'>) => {
    await this.respond(() => {
      if (!(input.startsOn <= input.endsOn)) throw new ApiError('The leave must end on or after its first day.');
      if (input.reason.trim().length < 5) throw new ApiError('Give a short reason.');
      const clash = this.state.leave.find((leaveRequest) => leaveRequest.staffId === input.staffId && ['pending', 'approved'].includes(leaveRequest.status) && leaveRequest.startsOn <= input.endsOn && input.startsOn <= leaveRequest.endsOn);
      if (clash) throw new ApiError('You already have leave requested or approved for some of these days.');
      this.state.leave.push({ ...input, reason: input.reason.trim(), id: this.nextId('lv'), status: 'pending', requestedAt: new Date().toISOString() });
    });
    this.emit();
  };

  decideLeave = async (id: string, approve: boolean, note: string, actorId: string) => {
    await this.respond(() => {
      const leaveRequest = this.state.leave.find((candidate) => candidate.id === id);
      if (!leaveRequest || leaveRequest.status !== 'pending') throw new ApiError('Only pending requests can be decided.');
      if (!approve && note.trim().length < 5) throw new ApiError('Tell the staff member why, briefly.');
      Object.assign(leaveRequest, { status: approve ? 'approved' : 'declined', decidedBy: actorId, decidedAt: new Date().toISOString(), decisionNote: note.trim() || undefined });
    });
    this.emit();
  };

  cancelLeave = async (id: string) => {
    await this.respond(() => {
      const leaveRequest = this.state.leave.find((candidate) => candidate.id === id);
      if (!leaveRequest || leaveRequest.status !== 'pending') throw new ApiError('Only pending requests can be cancelled.');
      leaveRequest.status = 'cancelled';
    });
    this.emit();
  };

  /** Common in Nigerian nursery/primary schools: the class teacher takes every subject in the class. */
  assignAllSubjectsToClassTeacher = async (classGroupId: string) => {
    await this.respond(() => {
      const classGroup = this.state.classGroups.find((candidate) => candidate.id === classGroupId);
      if (!classGroup?.classTeacherId) throw new ApiError('Choose a class teacher first.');
      this.state.teaching = this.state.teaching.filter((teachingAssignment) => !(teachingAssignment.classGroupId === classGroupId && teachingAssignment.kind === 'subject_teacher'));
      for (const subject of classGroup.subjects) this.state.teaching.push({ staffId: classGroup.classTeacherId, classGroupId, kind: 'subject_teacher', subject });
    });
    this.emit();
  };

  workload = (campusId: string | null) =>
    this.respond((): Workload[] =>
      this.state.staff
        .filter((staffMember) => staffMember.role === 'Teacher' && (!campusId || staffMember.campusId === campusId))
        .map((staffMember) => {
          const mine = this.state.teaching.filter((teachingAssignment) => teachingAssignment.staffId === staffMember.id);
          const classes = [...new Set(mine.map((teachingAssignment) => teachingAssignment.classGroupId))];
          const subjectPairs = mine.filter((teachingAssignment) => teachingAssignment.subject);
          return {
            staffId: staffMember.id,
            classes,
            formClasses: mine.filter((teachingAssignment) => teachingAssignment.kind === 'class_teacher').map((teachingAssignment) => teachingAssignment.classGroupId),
            subjectSlots: subjectPairs.length,
            pupils: this.state.students.filter((student) => student.status === 'active' && classes.includes(student.classGroupId)).length,
            outstandingScores: this.state.scores.filter((score) => subjectPairs.some((subjectPair) => subjectPair.classGroupId === score.classGroupId && subjectPair.subject === score.subject) && (score.ca1 === null || score.ca2 === null)).length,
          };
        }),
    );
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** One-time activation code, e.g. "K7QM-2XPA" (no ambiguous characters such as 0/O or 1/I). */
function oneTimeCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const chars = [...bytes].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

const ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export const api = new DemoApi();
