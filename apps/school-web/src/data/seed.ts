// Synthetic, internally consistent demo data for "BrightPath Schools" (PRD §10.2). Deterministic:
// the same seed always produces the same school, so counts, balances and charts agree across screens.
import { reachOf } from '../domain/audience';
import { classLabel, LEVEL_LADDER, termLabel } from '../domain/calendar';
import { isSecondary, sectionOfLevel, subjectsFor } from '../domain/curriculum';
import { DEFAULT_COMMUNICATION_HOURS } from '../domain/communication';
import { DEFAULT_TIMETABLE_RULES, generateTimetable, type TimetableRules } from '../domain/timetable';
import { shuffled } from '../domain/cbt';
import { averageOf, DEFAULT_ASSESSMENT, gradeFor } from '../domain/grading';
import { addDays, DEMO_TODAY, previousSchoolDays } from '../domain/dates';
import type {
  AcademicSession,
  LeaveRequest,
  MeetingRequest,
  TimetableSlot,
  LessonPlan,
  AdmissionApplication,
  Observation,
  RecognitionCategory,
  Recognition,
  PortfolioItem,
  BoardingHouse,
  BoardingRoll,
  MissingAlert,
  Exeat,
  Question,
  ExamDevice,
  ExamPaper,
  ExamSitting,
  ExamAttempt,
  ExamAuditEvent,
  ExamHallServer,
  NurturaSchool,
  RecordTransfer,
  Passkey,
  Organiser,
  Opportunity,
  Nomination,
  OpportunityInterest,
  WarningNote,
  AssistantAuditEntry,
  Book,
  Loan,
  InventoryItem,
  StockMovement,
  BusRoute,
  RouteRider,
  TripLog,
  TripStatus,
  ImprovementPlan,
  RegionalCell,
  StaffAttendance,
  StudentAccount,
  Subscription,
  SupportTicket,
  Announcement,
  Conversation,
  ReportCard,
  ReportCardLine,
  ScoreRow,
  TeachingAssignment,
  Assignment,
  AssignmentRecipient,
  AttendanceCorrection,
  AttendanceEntry,
  AttendanceSession,
  AttendanceStatus,
  BankDetails,
  ClassGroup,
  Delivery,
  Guardian,
  LedgerEntry,
  PaymentEvidence,
  Persona,
  School,
  SectionName,
  Staff,
  Student,
} from './types';

export interface DemoState {
  school: School;
  bank: BankDetails;
  personas: Persona[];
  staff: Staff[];
  classGroups: ClassGroup[];
  students: Student[];
  guardians: Guardian[];
  sessions: AttendanceSession[];
  entries: AttendanceEntry[];
  corrections: AttendanceCorrection[];
  assignments: Assignment[];
  ledger: LedgerEntry[];
  evidence: PaymentEvidence[];
  receiptSeq: Record<string, number>;
  teaching: TeachingAssignment[];
  announcements: Announcement[];
  conversations: Conversation[];
  scores: ScoreRow[];
  reportCards: ReportCard[];
  accounts: StudentAccount[];
  tickets: SupportTicket[];
  subscription: Subscription;
  staffAttendance: StaffAttendance[];
  leave: LeaveRequest[];
  meetings: MeetingRequest[];
  timetable: TimetableSlot[];
  /** The rules the last generated timetable followed, reused next time. */
  timetableRules: TimetableRules;
  lessonPlans: LessonPlan[];
  applications: AdmissionApplication[];
  observations: Observation[];
  recognitionCategories: RecognitionCategory[];
  recognitions: Recognition[];
  portfolio: PortfolioItem[];
  houses: BoardingHouse[];
  rolls: BoardingRoll[];
  missingAlerts: MissingAlert[];
  exeats: Exeat[];
  questions: Question[];
  examDevices: ExamDevice[];
  papers: ExamPaper[];
  sittings: ExamSitting[];
  attempts: ExamAttempt[];
  examAudit: ExamAuditEvent[];
  hallServers: ExamHallServer[];
  nurturaSchools: NurturaSchool[];
  transfers: RecordTransfer[];
  passkeys: Passkey[];
  organisers: Organiser[];
  opportunities: Opportunity[];
  nominations: Nomination[];
  opportunityInterests: OpportunityInterest[];
  warningNotes: WarningNote[];
  assistantAudit: AssistantAuditEntry[];
  books: Book[];
  loans: Loan[];
  inventory: InventoryItem[];
  stockMovements: StockMovement[];
  routes: BusRoute[];
  riders: RouteRider[];
  tripLogs: TripLog[];
  improvementPlans: ImprovementPlan[];
  regionalCells: RegionalCell[];
}

function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const FEMALE = ['Adaeze', 'Amara', 'Chiamaka', 'Funmilayo', 'Temitope', 'Aisha', 'Zainab', 'Ifeoma', 'Ngozi', 'Bisola', 'Kemi', 'Halima', 'Folake', 'Yetunde', 'Hauwa', 'Nneka', 'Damilola', 'Omolara', 'Fatima', 'Ebunoluwa'];
const MALE = ['Chinedu', 'Emeka', 'Tunde', 'Ibrahim', 'Olumide', 'Segun', 'Musa', 'Kelechi', 'Babatunde', 'Yusuf', 'Obinna', 'Femi', 'Ahmed', 'Ikenna', 'Dayo', 'Sani', 'Uche', 'Tobi', 'Gbenga', 'Chukwudi'];
const SURNAMES = ['Okafor', 'Adeyemi', 'Bello', 'Ogunleye', 'Mohammed', 'Nwosu', 'Balogun', 'Abubakar', 'Okoro', 'Afolabi', 'Ibrahim', 'Chukwu', 'Oladipo', 'Usman', 'Nnamdi', 'Adebayo', 'Yakubu', 'Obi', 'Lawal', 'Ajayi'];
const ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Nursery/primary subjects taken by someone other than the class teacher instead of the class teacher, keyed `classId|subject`. */
const PRIMARY_SPECIALISTS: Record<string, string> = {
  // The assistant in Nursery 1A takes rhymes and creative arts, which frees Funmi to teach Phonics in Nursery 1B.
  'cg-n1a|Rhymes and Social Habits': 'stf-asst-n1a', 'cg-n1a|Creative Arts': 'stf-asst-n1a',
  'cg-p4b|Computer Studies': 'stf-ict-lekki', 'cg-p5a|Computer Studies': 'stf-ict-lekki', 'cg-p6a|Computer Studies': 'stf-ict-lekki',
};

// One class for every level on the ladder (two in Nursery 1 and SSS 2 and 3). `teacherId` set = this class
// is handled by a teacher who already has another class (common in Nigerian nursery/primary schools: one
// teacher takes every subject for the classes they handle). Lekki runs Creche to Primary 6; Ikeja runs JSS 1 to SSS 3.
type SeedClass = Omit<ClassGroup, 'classTeacherId' | 'subjects' | 'section'> & { birthYear: number; teacher: string; teacherId?: string };
const LEKKI = 'cmp-lekki', IKEJA = 'cmp-ikeja';
const CLASSES: SeedClass[] = ([
  { id: 'cg-cra', campusId: LEKKI, level: 'Creche', arm: 'A', displayName: 'Creche A – Little Ones', birthYear: 2024, teacher: 'Mercy Bassey' },
  { id: 'cg-n1a', campusId: LEKKI, level: 'Nursery 1', arm: 'A', displayName: 'Nursery 1A – Sunshine', birthYear: 2022, teacher: 'Funmi Adeyemi' },
  { id: 'cg-n1b', campusId: LEKKI, level: 'Nursery 1', arm: 'B', displayName: 'Nursery 1B – Stars', birthYear: 2022, teacher: 'Blessing Okon' },
  { id: 'cg-n2a', campusId: LEKKI, level: 'Nursery 2', arm: 'A', displayName: 'Nursery 2A – Rainbow', birthYear: 2021, teacher: 'Kemi Oyelaran' },
  { id: 'cg-n3a', campusId: LEKKI, level: 'Nursery 3', arm: 'A', displayName: 'Nursery 3A – Bright Minds', birthYear: 2020, teacher: 'Ruth Akinola' },
  { id: 'cg-p1a', campusId: LEKKI, level: 'Primary 1', arm: 'A', displayName: 'Primary 1A – Excellent', birthYear: 2019, teacher: 'Rukayat Salami' },
  { id: 'cg-p2a', campusId: LEKKI, level: 'Primary 2', arm: 'A', displayName: 'Primary 2A – Wisdom', birthYear: 2018, teacher: 'Rukayat Salami', teacherId: 'stf-cg-p1a' },
  { id: 'cg-p3a', campusId: LEKKI, level: 'Primary 3', arm: 'A', displayName: 'Primary 3A – Pearl', birthYear: 2017, teacher: 'Daniel Ekpo' },
  { id: 'cg-p4b', campusId: LEKKI, level: 'Primary 4', arm: 'B', displayName: 'Primary 4B – Emerald', birthYear: 2016, teacher: 'Peter Okeke' },
  { id: 'cg-p5a', campusId: LEKKI, level: 'Primary 5', arm: 'A', displayName: 'Primary 5A – Ruby', birthYear: 2015, teacher: 'Victoria Nwosu' },
  { id: 'cg-p6a', campusId: LEKKI, level: 'Primary 6', arm: 'A', displayName: 'Primary 6A – Sapphire', birthYear: 2014, teacher: 'Samuel Adewale' },
  { id: 'cg-j1a', campusId: IKEJA, level: 'JSS 1', arm: 'A', displayName: 'JSS 1A – Diamond', birthYear: 2014, teacher: 'Kunle Fashola' },
  { id: 'cg-j2a', campusId: IKEJA, level: 'JSS 2', arm: 'A', displayName: 'JSS 2A – Wisdom', birthYear: 2013, teacher: 'Esther Danjuma' },
  { id: 'cg-j3a', campusId: IKEJA, level: 'JSS 3', arm: 'A', displayName: 'JSS 3A – Gold', birthYear: 2012, teacher: 'Musa Abdullahi' },
  { id: 'cg-s1a', campusId: IKEJA, level: 'SSS 1', arm: 'A', stream: 'Science', displayName: 'SSS 1A – Science', birthYear: 2011, teacher: 'Ngozi Nwafor' },
  { id: 'cg-s2a', campusId: IKEJA, level: 'SSS 2', arm: 'A', stream: 'Science', displayName: 'SSS 2A – Science', birthYear: 2010, teacher: 'Godwin Akpan' },
  { id: 'cg-s2b', campusId: IKEJA, level: 'SSS 2', arm: 'B', stream: 'Commercial', displayName: 'SSS 2B – Commercial', birthYear: 2010, teacher: 'Olumide Bankole' },
  { id: 'cg-s3a', campusId: IKEJA, level: 'SSS 3', arm: 'A', stream: 'Science', displayName: 'SSS 3A – Science', birthYear: 2008, teacher: 'Hadiza Garba' },
  { id: 'cg-s3b', campusId: IKEJA, level: 'SSS 3', arm: 'B', stream: 'Arts', displayName: 'SSS 3B – Arts', birthYear: 2009, teacher: 'Patience Ugo' },
] as SeedClass[]);

export const FEES: Record<SectionName, { tuition: number; books: number }> = {
  Creche: { tuition: 300_000, books: 15_000 },
  Nursery: { tuition: 350_000, books: 30_000 },
  Primary: { tuition: 420_000, books: 45_000 },
  'Junior Secondary': { tuition: 520_000, books: 60_000 },
  'Senior Secondary': { tuition: 580_000, books: 70_000 },
};
export const DEVELOPMENT_LEVY = 25_000;
const INVOICE_DATE = '2026-09-14';
const NAIRA = 100; // kobo per naira

export function createDemoState(seed = 20261125): DemoState {
  const random = seededRandom(seed);
  const pick = <Choice,>(choices: readonly Choice[]): Choice => choices[Math.floor(random() * choices.length)]!;
  const pad = (value: number, width: number) => String(value).padStart(width, '0');

  // 2026/2027 session: September to July, three terms, each with a mid-term break (synthetic dates).
  const session: AcademicSession = {
    name: '2026/2027',
    startsOn: '2026-09-14',
    endsOn: '2027-07-23',
    nextSessionStartsOn: '2027-09-13',
    terms: [
      { sequence: 1, name: 'First Term', startsOn: '2026-09-14', endsOn: '2026-12-18', midTermBreak: { startsOn: '2026-10-26', endsOn: '2026-10-30' } },
      { sequence: 2, name: 'Second Term', startsOn: '2027-01-11', endsOn: '2027-04-01', midTermBreak: { startsOn: '2027-02-15', endsOn: '2027-02-19' } },
      { sequence: 3, name: 'Third Term', startsOn: '2027-04-26', endsOn: '2027-07-23', midTermBreak: { startsOn: '2027-06-07', endsOn: '2027-06-11' } },
    ],
  };
  const school: School = {
    id: 'sch-brightpath',
    name: 'BrightPath Schools',
    shortCode: 'BPS',
    currentTerm: termLabel(session, DEMO_TODAY),
    session,
    assessment: { ...DEFAULT_ASSESSMENT, examWindow: { startsOn: '2026-12-07', endsOn: '2026-12-11' } },
    communicationHours: DEFAULT_COMMUNICATION_HOURS,
    attendanceTimes: [
      { campusId: 'cmp-lekki', section: 'all', rollCallAt: '07:45', lateAfter: '08:00' },
      { campusId: 'cmp-lekki', section: 'Nursery', rollCallAt: '08:00', lateAfter: '08:30' },
      { campusId: 'cmp-ikeja', section: 'all', rollCallAt: '07:30', lateAfter: '07:45' },
    ],
    campuses: [
      { id: 'cmp-lekki', code: 'LEK', name: 'Lekki campus' },
      { id: 'cmp-ikeja', code: 'IKJ', name: 'Ikeja campus' },
    ],
  };

  const staffPhone = () => `+23470${pad(Math.floor(random() * 1e8), 8)}`;
  const makeStaff = (id: string, fullName: string, title: string, role: Staff['role'], campusId: string, startedOn: string, hasLogin = true): Staff => ({
    id, fullName, title, role, campusId, startedOn, hasLogin, employmentStatus: 'active', phone: staffPhone(),
    email: hasLogin ? `${fullName.toLowerCase().replace(/[^a-z]+/g, '.')}@brightpath.example` : null,
  });
  const staff: Staff[] = [
    makeStaff('stf-proprietor', 'Adaeze Okafor', 'Proprietor', 'Proprietor', 'cmp-lekki', '2012-09-10'),
    makeStaff('stf-principal-lekki', 'Tunde Bakare', 'Head teacher, Lekki', 'Principal', 'cmp-lekki', '2016-01-04'),
    makeStaff('stf-principal-ikeja', 'Grace Ojo', 'Principal, Ikeja', 'Principal', 'cmp-ikeja', '2018-09-03'),
    makeStaff('stf-bursar', 'Ibrahim Musa', 'Bursar', 'Bursar', 'cmp-lekki', '2019-02-11'),
    makeStaff('stf-admin-lekki', 'Ronke Adeleke', 'School administrator, Lekki', 'Administrator', 'cmp-lekki', '2021-09-06'),
    makeStaff('stf-headmistress-lekki', 'Folake Adewale', 'Head mistress, Nursery and Primary, Lekki', 'Head Mistress', 'cmp-lekki', '2015-09-07'),
    makeStaff('stf-ahm-lekki', 'Nneka Uche', 'Assistant head mistress, Lekki', 'Assistant Head Mistress', 'cmp-lekki', '2019-09-02'),
    makeStaff('stf-vpacad-ikeja', 'Olumide Bankole', 'Vice principal (academics), Ikeja', 'Vice Principal (Academics)', 'cmp-ikeja', '2017-09-04'),
    makeStaff('stf-vpadmin-ikeja', 'Halima Garba', 'Vice principal (admin), Ikeja', 'Vice Principal (Admin)', 'cmp-ikeja', '2018-01-08'),
    makeStaff('stf-counsellor-ikeja', 'Ngozi Okeke', 'School counsellor, Ikeja', 'Counsellor', 'cmp-ikeja', '2022-09-05'),
    ...CLASSES.filter((seedClass) => !seedClass.teacherId).map((seedClass) => {
      const handled = CLASSES.filter((otherClass) => (otherClass.teacherId ?? `stf-${otherClass.id}`) === `stf-${seedClass.id}`).map((handledClass) => handledClass.displayName.split(' – ')[0]);
      const allSubjects = !isSecondary(sectionOfLevel(seedClass.level)) && !Object.keys(PRIMARY_SPECIALISTS).some((key) => key.startsWith(`${seedClass.id}|`));
      const title = handled.length > 1 ? `Class teacher, ${handled.join(' and ')} (all subjects)` : `Class teacher, ${seedClass.displayName}${allSubjects ? ' (all subjects)' : ''}`;
      return makeStaff(`stf-${seedClass.id}`, seedClass.teacher, title, 'Teacher', seedClass.campusId, `20${18 + Math.floor(random() * 7)}-09-0${1 + Math.floor(random() * 8)}`);
    }),
    // Specialist subject teachers and an assistant class teacher.
    makeStaff('stf-ict-ikeja', 'Stanley Nwachukwu', 'Computer Studies teacher, Ikeja', 'Teacher', 'cmp-ikeja', '2021-09-06'),
    makeStaff('stf-maths-ikeja', 'Ikechukwu Nnadi', 'Mathematics teacher (SSS 2–3), Ikeja', 'Teacher', 'cmp-ikeja', '2019-09-02'),
    makeStaff('stf-fmaths-ikeja', 'Tobi Adeleke', 'Further Mathematics teacher, Ikeja', 'Teacher', 'cmp-ikeja', '2022-09-05'),
    makeStaff('stf-english-ikeja', 'Chinwe Obi', 'English and Literature teacher (SSS), Ikeja', 'Teacher', 'cmp-ikeja', '2018-01-08'),
    makeStaff('stf-civic-ikeja', 'Emmanuel Okon', 'Civic Education teacher, Ikeja', 'Teacher', 'cmp-ikeja', '2021-01-11'),
    makeStaff('stf-french-ikeja', 'Amaka Udeh', 'French teacher, Ikeja', 'Teacher', 'cmp-ikeja', '2022-01-10'),
    makeStaff('stf-yoruba-ikeja', 'Adebola Ogundipe', 'Yoruba teacher, Ikeja', 'Teacher', 'cmp-ikeja', '2020-09-07'),
    { ...makeStaff('stf-ict-lekki', 'Chidinma Okoro', 'Computer Studies teacher, Lekki (Primary 4–6)', 'Teacher', 'cmp-lekki', '2023-09-04'), alsoAt: ['cmp-ikeja'] },
    makeStaff('stf-asst-n1a', 'Joy Edet', 'Assistant class teacher, Nursery 1A (Rhymes, Creative Arts)', 'Teacher', 'cmp-lekki', '2024-09-02'),
    // Non-teaching staff: no login needed, but they are part of the school (and counted for billing).
    makeStaff('stf-housemother-ikeja', 'Bisi Lawal', 'House mother, Queen Amina House', 'Non-teaching', 'cmp-ikeja', '2019-09-02'),
    makeStaff('stf-housemaster-ikeja', 'Yemi Coker', 'House master, Ajayi Crowther House', 'Non-teaching', 'cmp-ikeja', '2020-09-07'),
    makeStaff('stf-security-ikeja', 'Sunday Eze', 'Security officer, Ikeja', 'Non-teaching', 'cmp-ikeja', '2020-01-13', false),
    makeStaff('stf-driver-lekki', 'Bayo Olawale', 'School bus driver, Lekki', 'Non-teaching', 'cmp-lekki', '2022-04-25', false),
    makeStaff('stf-driver2-lekki', 'Emeka Nwankwo', 'School bus driver, Lekki', 'Non-teaching', 'cmp-lekki', '2023-09-04', false),
    makeStaff('stf-cook-lekki', 'Mama Nkechi Obi', 'Kitchen, Lekki', 'Non-teaching', 'cmp-lekki', '2017-09-04', false),
    makeStaff('stf-cleaner-ikeja', 'Hauwa Danladi', 'Cleaner, Ikeja', 'Non-teaching', 'cmp-ikeja', '2023-01-09', false),
  ];
  // Kunle Fashola (Mathematics, Ikeja) is also the exam officer: he schedules exams and sets their passwords.
  staff.find((staffMember) => staffMember.id === 'stf-cg-j1a')!.duties = ['exam_officer'];
  const classGroups: ClassGroup[] = CLASSES.map(({ birthYear: _b, teacher: _t, teacherId, ...classFields }) => ({ ...classFields, section: sectionOfLevel(classFields.level), classTeacherId: teacherId ?? `stf-${classFields.id}`, subjects: subjectsFor(classFields.level, classFields.stream) }));

  // Students and guardians -------------------------------------------------------------------
  const students: Student[] = [];
  const guardians: Guardian[] = [];
  let studentSequence = 0;
  const addStudent = (seedClass: (typeof CLASSES)[number], firstName: string, lastName: string, sex: 'F' | 'M'): Student => {
    studentSequence += 1;
    const month = 1 + Math.floor(random() * 12);
    const day = 1 + Math.floor(random() * 28);
    // SSS 3: some candidates have already turned 18 (relevant to adult-student activation, M9).
    const year = seedClass.id === 'cg-s3a' && random() < 0.35 ? 2007 : seedClass.birthYear;
    const student: Student = {
      id: `stu-${pad(studentSequence, 3)}`,
      nurturaId: `BPS-${Array.from({ length: 7 }, () => pick(ID_ALPHABET.split(''))).join('')}`,
      admissionNo: `BPS/${2026 - (seedClass.birthYear >= 2019 ? 0 : 2)}/${pad(studentSequence, 4)}`,
      firstName,
      lastName,
      dateOfBirth: `${year}-${pad(month, 2)}-${pad(day, 2)}`,
      sex,
      campusId: seedClass.campusId,
      classGroupId: seedClass.id,
      status: 'active',
    };
    students.push(student);
    return student;
  };
  const phone = () => `+23480${pad(Math.floor(random() * 1e8), 8)}`;

  // The Eze family: one parent, three children across two campuses (Scenario J).
  const seedClassById = (id: string) => CLASSES.find((seedClass) => seedClass.id === id)!;
  const eze = [addStudent(seedClassById('cg-n1a'), 'Amara', 'Eze', 'F'), addStudent(seedClassById('cg-p4b'), 'Obinna', 'Eze', 'M'), addStudent(seedClassById('cg-j2a'), 'Ifeoma', 'Eze', 'F')];
  guardians.push({ id: 'grd-chioma-eze', fullName: 'Chioma Eze', relationship: 'Mother', phone: '+2348031234567', email: 'chioma.eze@example.com', hasApp: true, studentIds: eze.map((student) => student.id) });

  // SSS 3: Chris has just turned 18 (activation demo); Zainab is 18+ with an active adult-student account.
  const chris = addStudent(seedClassById('cg-s3a'), 'Chris', 'Adebayo', 'M');
  chris.dateOfBirth = '2008-11-20';
  const zainab = addStudent(seedClassById('cg-s3a'), 'Zainab', 'Usman', 'F');
  zainab.dateOfBirth = '2007-05-02';
  for (const student of [chris, zainab]) student.dobVerified = { method: 'Birth certificate sighted at admission', by: 'stf-principal-ikeja', at: '2026-09-15T10:00:00+01:00' };
  guardians.push(
    { id: 'grd-chris', fullName: 'Bola Adebayo', relationship: 'Mother', phone: '+2348034440021', email: 'bola.adebayo@example.com', hasApp: true, studentIds: [chris.id] },
    { id: 'grd-zainab', fullName: 'Aliyu Usman', relationship: 'Father', phone: '+2348065550142', email: null, hasApp: false, studentIds: [zainab.id] },
  );

  for (const seedClass of CLASSES) {
    const target = 14;
    while (students.filter((student) => student.classGroupId === seedClass.id).length < target) {
      const sex = random() < 0.5 ? 'F' : 'M';
      const first = pick(sex === 'F' ? FEMALE : MALE);
      const last = pick(SURNAMES);
      // Keep names unique within a class so the demo never shows two identical pupils.
      if (students.some((student) => student.classGroupId === seedClass.id && student.firstName === first && student.lastName === last)) continue;
      const newStudent = addStudent(seedClass, first, last, sex);
      const isMother = random() < 0.6;
      const hasApp = random() < 0.6;
      guardians.push({
        id: `grd-${newStudent.id}`,
        fullName: `${pick(isMother ? FEMALE : MALE)} ${newStudent.lastName}`,
        relationship: isMother ? 'Mother' : 'Father',
        phone: phone(),
        email: hasApp && random() < 0.7 ? `parent.${newStudent.id}@example.com` : null,
        hasApp,
        studentIds: [newStudent.id],
      });
    }
  }

  // Attendance: ten previous school days plus today -------------------------------------------
  const sessions: AttendanceSession[] = [];
  const entries: AttendanceEntry[] = [];
  const days = previousSchoolDays(DEMO_TODAY, 10);
  const notYetMarkedToday = new Set(['cg-n1a', 'cg-s2a']);
  const statusRoll = (): AttendanceStatus => {
    const roll = random();
    return roll < 0.9 ? 'present' : roll < 0.94 ? 'late' : roll < 0.985 ? 'absent' : 'excused';
  };
  for (const classGroup of classGroups) {
    for (const date of [...days, DEMO_TODAY]) {
      if (date === DEMO_TODAY && notYetMarkedToday.has(classGroup.id)) continue;
      const minute = 30 + Math.floor(random() * 25);
      const at = `${date}T07:${pad(minute, 2)}:00+01:00`;
      sessions.push({ classGroupId: classGroup.id, date, status: 'submitted', submittedBy: classGroup.classTeacherId, submittedAt: at });
      for (const student of students.filter((candidate) => candidate.classGroupId === classGroup.id)) {
        entries.push({ id: `att-${classGroup.id}-${date}-${student.id}`, studentId: student.id, classGroupId: classGroup.id, date, status: statusRoll(), recordedBy: classGroup.classTeacherId, recordedAt: at });
      }
    }
  }
  // One audited correction (Scenario B): marked absent, later corrected to late by the principal.
  const yesterday = days[days.length - 1]!;
  const corrected = entries.find((entry) => entry.classGroupId === 'cg-n1a' && entry.date === yesterday && entry.studentId !== eze[0]!.id)!;
  corrected.status = 'late';
  const corrections: AttendanceCorrection[] = [
    {
      id: 'cor-001',
      entryId: corrected.id,
      previous: 'absent',
      next: 'late',
      reason: 'Arrived 8:40 with her father; gate register and front desk confirmed.',
      correctedBy: 'stf-principal-lekki',
      correctedAt: `${yesterday}T10:12:00+01:00`,
    },
  ];

  // Assignments -------------------------------------------------------------------------------
  const guardiansOf = (studentId: string) => guardians.filter((guardian) => guardian.studentIds.includes(studentId));
  const deliveredRecipients = (studentIds: string[], publishedAt: string): AssignmentRecipient[] =>
    studentIds.map((studentId) => {
      const deliveries: Delivery[] = [];
      for (const guardian of guardiansOf(studentId)) {
        deliveries.push({ guardianId: guardian.id, channel: 'in_app', status: 'delivered', updatedAt: publishedAt });
        if (guardian.hasApp && random() < 0.9) {
          deliveries.push({ guardianId: guardian.id, channel: 'push', status: random() < 0.4 ? 'read' : 'delivered', updatedAt: publishedAt });
        } else {
          if (guardian.hasApp) deliveries.push({ guardianId: guardian.id, channel: 'push', status: 'failed', updatedAt: publishedAt });
          const roll = random();
          deliveries.push({ guardianId: guardian.id, channel: 'sms', status: roll < 0.85 ? 'delivered' : roll < 0.93 ? 'sent' : 'failed', updatedAt: publishedAt });
        }
      }
      const reached = deliveries.some((delivery) => delivery.channel !== 'in_app' && (delivery.status === 'delivered' || delivery.status === 'read'));
      const acknowledged = reached && random() < 0.65;
      return {
        studentId,
        deliveries,
        acknowledgedAt: acknowledged ? publishedAt.replace('T15', 'T19') : null,
        acknowledgedBy: acknowledged ? guardiansOf(studentId)[0]!.id : null,
        submission: acknowledged && random() < 0.55 ? 'submitted' : 'pending',
      };
    });
  const studentsIn = (id: string) => students.filter((student) => student.classGroupId === id).map((student) => student.id);
  const assignment = (id: string, classGroupId: string, subject: string, title: string, instructions: string, materials: string, issuedOn: string, dueOn: string): Assignment => {
    const publishedAt = `${issuedOn}T15:05:00+01:00`;
    return { id, classGroupId, subject, authorId: `stf-${classGroupId}`, title, instructions, materials, issuedOn, dueOn, status: 'published', publishedAt, recipients: deliveredRecipients(studentsIn(classGroupId), publishedAt) };
  };
  const assignments: Assignment[] = [
    assignment('asg-001', 'cg-n1a', 'Numeracy', 'Trace numbers 1 to 10', 'Trace each number twice and colour the matching objects.', 'page 8 of the Numeracy workbook', addDays(DEMO_TODAY, -2), addDays(DEMO_TODAY, 2)),
    assignment('asg-002', 'cg-p4b', 'Mathematics', 'Fractions worksheet', 'Complete questions 1–12. Show your working for questions 9–12.', 'worksheet 6 (sent home in the homework diary)', addDays(DEMO_TODAY, -1), addDays(DEMO_TODAY, 2)),
    assignment('asg-003', 'cg-j2a', 'Basic Science', 'Label a plant cell', 'Draw and label a plant cell. Write one sentence on the function of each part.', 'chapter 4, pages 41–43 of the Basic Science textbook', addDays(DEMO_TODAY, -6), addDays(DEMO_TODAY, -1)),
  ];

  // Fees: first-term invoices, confirmed payments and pending evidence -------------------------------
  const ledger: LedgerEntry[] = [];
  const evidence: PaymentEvidence[] = [];
  const receiptSeq: Record<string, number> = { LEK: 0, IKJ: 0 };
  const campusCode = (student: Student) => school.campuses.find((campus) => campus.id === student.campusId)!.code;
  const invoiceTotal = (student: Student) => {
    const fees = FEES[classGroups.find((classGroup) => classGroup.id === student.classGroupId)!.section];
    return (fees.tuition + fees.books + DEVELOPMENT_LEVY) * NAIRA;
  };
  const term = termLabel(session, INVOICE_DATE);
  const pay = (student: Student, amountKobo: number, date: string, ref: string) => {
    const code = campusCode(student);
    receiptSeq[code] = (receiptSeq[code] ?? 0) + 1;
    ledger.push({ id: `led-${student.id}-pay-${receiptSeq[code]}`, studentId: student.id, date, kind: 'payment', description: `Bank transfer ${ref}`, amountKobo: -amountKobo, receiptNo: `BPS-${code}-2026-${pad(receiptSeq[code]!, 6)}`, term });
  };
  const unpaid: Student[] = [];
  for (const student of students) {
    const fees = FEES[classGroups.find((classGroup) => classGroup.id === student.classGroupId)!.section];
    ledger.push(
      { id: `led-${student.id}-inv-1`, studentId: student.id, date: INVOICE_DATE, kind: 'invoice', description: 'Tuition, first term', amountKobo: fees.tuition * NAIRA, term },
      { id: `led-${student.id}-inv-2`, studentId: student.id, date: INVOICE_DATE, kind: 'invoice', description: 'Books and materials', amountKobo: fees.books * NAIRA, term },
      { id: `led-${student.id}-inv-3`, studentId: student.id, date: INVOICE_DATE, kind: 'invoice', description: 'Development levy', amountKobo: DEVELOPMENT_LEVY * NAIRA, term },
    );
    const total = invoiceTotal(student);
    const ref = `TRF/${pad(Math.floor(random() * 1e6), 6)}`;
    if (student.id === eze[0]!.id) pay(student, total, '2026-09-10', ref);
    else if (student.id === eze[1]!.id) pay(student, total / 2, '2026-09-12', ref);
    else if (student.id === eze[2]!.id) unpaid.push(student);
    else {
      const roll = random();
      if (roll < 0.55) pay(student, total, addDays('2026-09-01', Math.floor(random() * 20)), ref);
      else if (roll < 0.8) pay(student, Math.round(total / 2), addDays('2026-09-05', Math.floor(random() * 30)), ref);
      else unpaid.push(student);
    }
  }
  const submitEvidence = (student: Student, status: PaymentEvidence['status'], daysAgo: number, note?: string) => {
    const guardian = guardiansOf(student.id)[0]!;
    evidence.push({
      id: `evd-${student.id}`,
      studentId: student.id,
      guardianId: guardian.id,
      amountKobo: invoiceTotal(student),
      paidOn: addDays(DEMO_TODAY, -daysAgo),
      bankReference: `TRF/${pad(Math.floor(random() * 1e6), 6)}`,
      payerName: guardian.fullName,
      status,
      submittedAt: `${addDays(DEMO_TODAY, -daysAgo)}T18:20:00+01:00`,
      reviewNote: note,
    });
  };
  submitEvidence(eze[2]!, 'submitted', 1);
  unpaid.filter((student) => !eze.includes(student)).slice(0, 4).forEach((student, index) => submitEvidence(student, 'submitted', index + 1));
  const clarificationStudent = unpaid.filter((student) => !eze.includes(student))[4];
  if (clarificationStudent) submitEvidence(clarificationStudent, 'clarification_requested', 6, 'The transfer reference is not on our statement. Please send the full bank receipt.');

  // A family whose only child graduated last session: general announcements no longer reach them (lifecycle rule).
  studentSequence += 1;
  const alumnus: Student = {
    id: `stu-${pad(studentSequence, 3)}`, nurturaId: 'BPS-ALUMN1X', admissionNo: `BPS/2020/${pad(studentSequence, 4)}`, firstName: 'Tolu', lastName: 'Bello',
    dateOfBirth: '2008-03-14', sex: 'M', campusId: 'cmp-ikeja', classGroupId: 'cg-s3a', status: 'graduated', leftOn: '2026-07-24',
  };
  students.push(alumnus);
  guardians.push({ id: 'grd-folake-bello', fullName: 'Folake Bello', relationship: 'Mother', phone: '+2348025550199', email: null, hasApp: true, studentIds: [alumnus.id] });

  // Teaching assignments: nursery/primary class teachers teach their class's subjects; secondary teachers
  // teach one subject across several classes (a teacher can have more than one class).
  const teaching: TeachingAssignment[] = [];
  for (const classGroup of classGroups) {
    teaching.push({ staffId: classGroup.classTeacherId, classGroupId: classGroup.id, kind: 'class_teacher', subject: null });
    if (!isSecondary(classGroup.section)) {
      for (const subject of classGroup.subjects) teaching.push({ staffId: PRIMARY_SPECIALISTS[`${classGroup.id}|${subject}`] ?? classGroup.classTeacherId, classGroupId: classGroup.id, kind: 'subject_teacher', subject });
    }
  }
  // A class can have more than one form teacher: Nursery 1A has an assistant alongside the lead.
  teaching.push({ staffId: 'stf-asst-n1a', classGroupId: 'cg-n1a', kind: 'class_teacher', subject: null });
  teaching.push({ staffId: 'stf-cg-n1a', classGroupId: 'cg-n1b', kind: 'subject_teacher', subject: 'Phonics' });
  // Secondary: specialist subject teachers across classes (a teacher can have more than one class). Keys are
  // `classId|subject`, then `JSS|subject` or `SSS|subject`, then `subject`. Loads are kept near 30 lessons a week.
  const secondaryTeachers: Record<string, string> = {
    'cg-s1a|Mathematics': 'stf-cg-j1a', 'JSS|Mathematics': 'stf-cg-j1a', 'Basic Technology': 'stf-cg-j1a',
    'SSS|Mathematics': 'stf-maths-ikeja', 'Further Mathematics': 'stf-fmaths-ikeja',
    'JSS|English Language': 'stf-cg-j2a', 'Social Studies': 'stf-cg-j2a',
    'SSS|English Language': 'stf-english-ikeja', 'Literature in English': 'stf-english-ikeja',
    'Civic Education': 'stf-civic-ikeja',
    'Security Education': 'stf-cg-j3a', 'Cultural and Creative Arts': 'stf-cg-j3a', 'Physical and Health Education': 'stf-cg-j3a', 'JSS|Agricultural Science': 'stf-cg-j3a',
    'Home Economics': 'stf-cg-s1a', Geography: 'stf-cg-s1a', 'SSS|Agricultural Science': 'stf-cg-s1a',
    'Basic Science': 'stf-cg-s2a', Physics: 'stf-cg-s2a',
    Economics: 'stf-cg-s2b', 'Financial Accounting': 'stf-cg-s2b', Commerce: 'stf-cg-s2b', 'Office Practice': 'stf-cg-s2b', Marketing: 'stf-cg-s2b', 'Business Studies': 'stf-cg-s2b',
    Chemistry: 'stf-cg-s3a', Biology: 'stf-cg-s3a',
    Government: 'stf-cg-s3b', History: 'stf-cg-s3b', 'Christian Religious Studies': 'stf-cg-s3b', 'Religious Studies': 'stf-cg-s3b',
    'Computer Studies': 'stf-ict-ikeja', French: 'stf-french-ikeja', Yoruba: 'stf-yoruba-ikeja',
  };
  for (const classGroup of classGroups.filter((candidate) => isSecondary(candidate.section))) {
    for (const subject of classGroup.subjects) {
      const level = classGroup.section === 'Junior Secondary' ? 'JSS' : 'SSS';
      const staffId = secondaryTeachers[`${classGroup.id}|${subject}`] ?? secondaryTeachers[`${level}|${subject}`] ?? secondaryTeachers[subject];
      if (!staffId) throw new Error(`Seed: no teacher for ${subject}`);
      teaching.push({ staffId, classGroupId: classGroup.id, kind: 'subject_teacher', subject });
    }
  }

  // Results: this term's continuous assessments (exams are 7–11 December) -------------------------
  const active = students.filter((student) => student.status === 'active');
  const ability = new Map(active.map((student) => [student.id, 0.45 + random() * 0.45]));
  const pctScore = (studentId: string, max: number) => Math.max(0, Math.min(max, Math.round((ability.get(studentId)! + (random() - 0.5) * 0.3) * max)));
  const scores: ScoreRow[] = [];
  const caPending = new Set(['cg-j2a|Mathematics', 'cg-n1a|Phonics']); // second CA not yet entered: left for the demo teacher
  for (const classGroup of classGroups) {
    for (const subject of classGroup.subjects) {
      const owner = teaching.find((teachingAssignment) => teachingAssignment.classGroupId === classGroup.id && teachingAssignment.subject === subject)!.staffId;
      for (const student of active.filter((candidate) => candidate.classGroupId === classGroup.id)) {
        const pending = caPending.has(`${classGroup.id}|${subject}`);
        scores.push({
          studentId: student.id, classGroupId: classGroup.id, subject, ca1: pctScore(student.id, 20), ca2: pending ? null : pctScore(student.id, 20), exam: null,
          updatedBy: owner, updatedAt: `${addDays(DEMO_TODAY, -3)}T16:00:00+01:00`,
        });
      }
    }
  }

  // Last session's Third Term report cards (frozen snapshots, in the class the student was in then) ------
  const reportCards: ReportCard[] = [];
  const bands = DEFAULT_ASSESSMENT.bands;
  for (const student of active) {
    const classGroup = classGroups.find((candidate) => candidate.id === student.classGroupId)!;
    const prevLevel = LEVEL_LADDER[LEVEL_LADDER.indexOf(classGroup.level as (typeof LEVEL_LADDER)[number]) - 1];
    if (!prevLevel) continue;
    const lines: ReportCardLine[] = subjectsFor(prevLevel, classGroup.stream).map((subject) => {
      const ca1 = pctScore(student.id, 20), ca2 = pctScore(student.id, 20), exam = pctScore(student.id, 60);
      const total = ca1 + ca2 + exam;
      const band = gradeFor(total, bands);
      return { subject, ca1, ca2, exam, total, grade: band.grade, remark: band.remark };
    });
    const sorted = [...lines].sort((first, second) => second.total - first.total);
    const best = sorted[0]!.subject, weakest = sorted.at(-1)!.subject;
    const average = averageOf(lines);
    reportCards.push({
      id: `rc-${student.id}-2025-3`,
      studentId: student.id,
      session: '2025/2026',
      term: 'Third Term',
      className: classLabel(prevLevel, classGroup.arm),
      lines,
      average,
      attendance: { present: 58 + Math.floor(random() * 5), schoolDays: 62 },
      classTeacherComment: `${student.firstName} does well in ${best} and joins in readily in class. Next step: steady practice in ${weakest}, with short daily exercises at home.`,
      principalComment: average >= 70 ? 'An excellent session. Keep it up.' : average >= 55 ? 'A good session with clear strengths. Well done.' : `Steady effort. With support in ${weakest}, ${student.firstName} will keep improving.`,
      outcome: `Promoted to ${classLabel(classGroup.level, classGroup.arm)}`,
      nextTermBegins: '2026-09-14',
      publishedAt: '2026-07-24T12:00:00+01:00',
    });
  }

  // Announcements -------------------------------------------------------------------------------
  const announce = (announcement: Omit<Announcement, 'reached'>): Announcement => {
    const total = announcement.audience.type === 'staff' ? staff.length : reachOf(announcement.audience, students, guardians).guardians.length;
    return { ...announcement, reached: total - Math.floor(total * 0.03) };
  };
  const announcements: Announcement[] = [
    announce({ id: 'ann-001', title: 'Second Term resumes Monday, 11 January 2027', category: 'resumption', audience: { type: 'school' }, authorId: 'stf-proprietor', publishedAt: '2026-11-20T10:00:00+01:00', body: 'First Term ends on Friday, 18 December 2026. Second Term begins on Monday, 11 January 2027. Pupils should resume in full uniform with their books for the new term.' }),
    announce({ id: 'ann-002', title: 'PTA meeting: Saturday, 5 December, 10:00am', category: 'pta', audience: { type: 'campus', campusId: 'cmp-lekki' }, authorId: 'stf-principal-lekki', publishedAt: '2026-11-18T09:30:00+01:00', body: 'Venue: Lekki campus hall.\nAgenda:\n1. First Term report\n2. Christmas concert arrangements\n3. School bus routes for Second Term\n4. Any other business' }),
    announce({ id: 'ann-003', title: 'First Term examinations: 7–11 December', category: 'exams', audience: { type: 'school' }, authorId: 'stf-proprietor', publishedAt: '2026-11-23T08:00:00+01:00', body: 'Examinations hold from Monday 7 to Friday 11 December. Timetables are in your child’s homework diary. Please make sure your child arrives by 7:30am each day.' }),
    announce({ id: 'ann-004', title: 'Christmas concert costumes', category: 'event', audience: { type: 'class', classGroupId: 'cg-n1a' }, authorId: 'stf-cg-n1a', publishedAt: '2026-11-24T15:20:00+01:00', body: 'Nursery 1A will perform “Little Stars” at the Christmas concert on 17 December. Please send a plain white T-shirt to school by Friday, 11 December.' }),
    announce({ id: 'ann-005', title: 'Staff meeting: Friday, 27 November, 3:00pm', category: 'general', audience: { type: 'staff', campusId: null }, authorId: 'stf-proprietor', publishedAt: '2026-11-19T12:00:00+01:00', body: 'All teaching staff. Agenda: examination invigilation roster and report-card timelines.' }),
  ];

  // Parent–teacher messages ----------------------------------------------------------------------------
  const otherN1a = active.find((student) => student.classGroupId === 'cg-n1a' && student.lastName !== 'Eze')!;
  const j1aStudent = active.find((student) => student.classGroupId === 'cg-j1a')!;
  const makeMessage = (id: string, authorType: 'guardian' | 'staff', authorId: string, body: string, sentAt: string, readAt: string | null = null, outsideHours = false) => ({ id, authorType, authorId, body, sentAt, readAt, ...(outsideHours ? { outsideHours } : {}) });
  const p5aStudent = active.find((student) => student.classGroupId === 'cg-p5a')!;
  const p4bStudent = active.find((student) => student.classGroupId === 'cg-p4b' && student.id !== eze[1]!.id)!;
  const conversations: Conversation[] = [
    {
      id: 'cnv-001', studentId: eze[0]!.id, guardianId: 'grd-chioma-eze', to: { kind: 'staff', staffId: 'stf-cg-n1a' }, subject: 'Amara’s reading book', status: 'resolved', reported: false,
      messages: [
        makeMessage('m1', 'guardian', 'grd-chioma-eze', 'Good afternoon Miss Adeyemi. Amara came home without her reading book today. Is it still in class?', '2026-11-23T16:10:00+01:00', '2026-11-23T16:40:00+01:00'),
        makeMessage('m2', 'staff', 'stf-cg-n1a', 'Good afternoon Mrs Eze. Yes, it was on her table. I have put it in her school bag for tomorrow.', '2026-11-23T16:45:00+01:00', '2026-11-23T16:58:00+01:00'),
        makeMessage('m3', 'guardian', 'grd-chioma-eze', 'Thank you very much!', '2026-11-23T17:02:00+01:00', '2026-11-24T07:35:00+01:00', true),
      ],
    },
    {
      id: 'cnv-002', studentId: eze[2]!.id, guardianId: 'grd-chioma-eze', to: { kind: 'office' }, subject: 'First Term fees for Ifeoma', status: 'open', ownerId: 'stf-principal-ikeja', reported: false,
      messages: [
        makeMessage('m4', 'guardian', 'grd-chioma-eze', 'I paid Ifeoma’s First Term fees by transfer yesterday and uploaded the details. Please confirm when you see it.', '2026-11-24T19:05:00+01:00', '2026-11-25T08:10:00+01:00', true),
        makeMessage('m5', 'staff', 'stf-principal-ikeja', 'Thank you, Mrs Eze. The bursar will confirm once it shows on the school’s bank statement. You will see the receipt in the app.', '2026-11-25T08:20:00+01:00'),
      ],
    },
    {
      id: 'cnv-003', studentId: otherN1a.id, guardianId: `grd-${otherN1a.id}`, to: { kind: 'staff', staffId: 'stf-cg-n1a' }, subject: `${otherN1a.firstName} will be absent on Friday`, status: 'open', reported: false,
      messages: [makeMessage('m6', 'guardian', `grd-${otherN1a.id}`, `Good evening. ${otherN1a.firstName} has a hospital appointment on Friday morning and will come to school after 11am.`, '2026-11-24T20:15:00+01:00', null, true)],
    },
    {
      id: 'cnv-004', studentId: j1aStudent.id, guardianId: `grd-${j1aStudent.id}`, to: { kind: 'staff', staffId: 'stf-cg-j1a' }, subject: 'Extra help with fractions', status: 'open', reported: false,
      messages: [makeMessage('m7', 'guardian', `grd-${j1aStudent.id}`, `Good afternoon Mr Fashola. ${j1aStudent.firstName} is finding fractions difficult. Is there anything we can practise at home before the exams?`, '2026-11-25T13:40:00+01:00')],
    },
    {
      // A subject teacher, not the class teacher: parents can message anyone who teaches their child.
      id: 'cnv-005', studentId: eze[2]!.id, guardianId: 'grd-chioma-eze', to: { kind: 'staff', staffId: 'stf-cg-j1a' }, subject: 'Mathematics homework for Ifeoma', status: 'open', reported: false,
      messages: [makeMessage('m8', 'guardian', 'grd-chioma-eze', 'Good morning Mr Fashola. Ifeoma says she missed the Mathematics homework instructions on Monday. Could you tell me what was set?', '2026-11-25T09:05:00+01:00', '2026-11-25T10:20:00+01:00')],
    },
    {
      // Escalated by the parent after a week without resolution; the principal now shares the conversation.
      id: 'cnv-006', studentId: p5aStudent.id, guardianId: `grd-${p5aStudent.id}`, to: { kind: 'staff', staffId: 'stf-cg-p5a' }, subject: `${p5aStudent.firstName}’s missing textbook`, status: 'open', reported: false,
      escalation: { toStaffId: 'stf-principal-lekki', byType: 'guardian', byId: `grd-${p5aStudent.id}`, reason: 'No answer for over a week and the textbook is still missing.', at: '2026-11-24T08:15:00+01:00' },
      messages: [
        makeMessage('m9', 'guardian', `grd-${p5aStudent.id}`, `Good afternoon Mrs Nwosu. ${p5aStudent.firstName}’s Basic Science textbook was collected in class two weeks ago and has not been returned.`, '2026-11-16T15:30:00+01:00', '2026-11-17T08:05:00+01:00'),
        makeMessage('m10', 'guardian', `grd-${p5aStudent.id}`, 'Please, any update? The exams are close and the book has notes in it.', '2026-11-23T15:50:00+01:00', '2026-11-24T08:20:00+01:00'),
      ],
    },
    {
      // To the office, outside communication hours, not yet taken by anyone.
      id: 'cnv-007', studentId: p4bStudent.id, guardianId: `grd-${p4bStudent.id}`, to: { kind: 'office' }, subject: 'Change of school bus pickup point', status: 'open', ownerId: null, reported: false,
      messages: [makeMessage('m11', 'guardian', `grd-${p4bStudent.id}`, `Good evening. We have moved to Ajah. From Monday, can ${p4bStudent.firstName} be picked up at the Abraham Adesanya roundabout instead of Admiralty Way?`, '2026-11-24T21:40:00+01:00', null, true)],
    },
  ];


  // Timetable (M12): a clash-free week generated from teaching assignments.
  const timetable = generateTimetable(classGroups, teaching).slots;

  // Lesson plans (M12): this week mostly approved; next week (revision before exams) partly in.
  const THIS_WEEK = '2026-11-23', NEXT_WEEK = '2026-11-30';
  const TOPICS: Record<string, string> = {
    Mathematics: 'Simple equations: forming and solving', 'English Language': 'Comprehension and summary writing', 'Basic Science': 'Living and non-living things',
    Phonics: 'Blending three-letter words', Numeracy: 'Counting and writing 11 to 20', Literacy: 'Letter sounds a to m', Physics: 'Motion: speed, velocity and acceleration',
    Chemistry: 'Acids, bases and salts', Biology: 'The cell and its functions', 'Computer Studies': 'Parts of a computer and their uses', 'Civic Education': 'Values: honesty and integrity',
  };
  const lessonPlans: LessonPlan[] = [];
  let lessonPlanSequence = 0;
  const plan = (teachingAssignment: TeachingAssignment, weekStarting: string, status: LessonPlan['status'], reviewer?: string, note?: string): LessonPlan => {
    lessonPlanSequence += 1;
    const revision = weekStarting === NEXT_WEEK;
    return {
      id: `lp-${pad(lessonPlanSequence, 4)}`, staffId: teachingAssignment.staffId, classGroupId: teachingAssignment.classGroupId, subject: teachingAssignment.subject!, weekStarting,
      topic: revision ? `Revision for First Term examinations` : TOPICS[teachingAssignment.subject!] ?? `${teachingAssignment.subject}: consolidation of second half-term topics`,
      objectives: revision ? 'By the end of the week pupils should answer past questions on this term’s topics confidently.' : 'By the end of the week pupils should explain the main ideas and apply them to simple examples.',
      activities: 'Introduction with a short recap; teacher demonstration; group work; individual practice; review of answers.',
      resources: 'Class textbook, chalkboard, charts and worksheets.',
      evaluation: 'Five short questions at the end of each lesson; homework marked the next day.',
      status, updatedAt: `${addDays(weekStarting, -3)}T17:00:00+01:00`,
      ...(status !== 'draft' ? { submittedAt: `${addDays(weekStarting, -3)}T17:00:00+01:00` } : {}),
      ...(reviewer ? { reviewedBy: reviewer, reviewedAt: `${addDays(weekStarting, -2)}T10:00:00+01:00`, reviewNote: note } : {}),
    };
  };
  const headOf = (classGroupId: string) => (classGroups.find((classGroup) => classGroup.id === classGroupId)!.campusId === 'cmp-lekki' ? 'stf-principal-lekki' : 'stf-principal-ikeja');
  for (const teachingAssignment of teaching.filter((candidate) => candidate.subject)) {
    const thisWeekRoll = random();
    if (thisWeekRoll < 0.85) lessonPlans.push(plan(teachingAssignment, THIS_WEEK, 'approved', headOf(teachingAssignment.classGroupId)));
    else if (thisWeekRoll < 0.95) lessonPlans.push(plan(teachingAssignment, THIS_WEEK, 'submitted'));
    const nextWeekRoll = random();
    if (teachingAssignment.staffId === 'stf-cg-j1a' && teachingAssignment.classGroupId === 'cg-j2a') lessonPlans.push(plan(teachingAssignment, NEXT_WEEK, 'returned', 'stf-principal-ikeja', 'Please add two worked examples on simultaneous equations and say which past questions you will use.'));
    else if (nextWeekRoll < 0.35) lessonPlans.push(plan(teachingAssignment, NEXT_WEEK, 'submitted'));
    else if (nextWeekRoll < 0.5) lessonPlans.push(plan(teachingAssignment, NEXT_WEEK, 'draft'));
  }

  // Admissions (M12): applications for the January intake and next session.
  const app = (sequence: number, details: Omit<AdmissionApplication, 'id' | 'reference' | 'history' | 'createdAt'>, createdAt: string, history: AdmissionApplication['history']): AdmissionApplication =>
    ({ ...details, id: `app-${pad(sequence, 3)}`, reference: `APP-2026-${pad(sequence + 10, 4)}`, createdAt, history: [{ at: createdAt, status: 'applied', by: 'stf-admin-lekki' }, ...history] });
  const applications: AdmissionApplication[] = [
    app(1, { campusId: 'cmp-lekki', levelSought: 'Creche', child: { firstName: 'Chidera', lastName: 'Eze', dateOfBirth: '2024-08-02', sex: 'F' }, guardian: { fullName: 'Chioma Eze', relationship: 'Mother', phone: '+2348031234567', email: 'chioma.eze@example.com' }, previousSchool: null, notes: 'Sibling of Amara (Nursery 1A). Starting in January.', status: 'accepted' },
      '2026-10-20T10:00:00+01:00', [{ at: '2026-10-28T12:00:00+01:00', status: 'offered', by: 'stf-principal-lekki' }, { at: '2026-11-02T09:30:00+01:00', status: 'accepted', by: 'stf-admin-lekki', note: 'Mother accepted by phone; acceptance fee paid.' }]),
    app(2, { campusId: 'cmp-lekki', levelSought: 'Primary 3', child: { firstName: 'Tobiloba', lastName: 'Akande', dateOfBirth: '2017-06-19', sex: 'M' }, guardian: { fullName: 'Funke Akande', relationship: 'Mother', phone: '+2348093345512', email: 'funke.akande@example.com' }, previousSchool: 'Grace Foundation School, Ajah', notes: null, status: 'assessment', assessment: { date: '2026-11-27', time: '10:00' } },
      '2026-11-12T11:20:00+01:00', [{ at: '2026-11-13T09:00:00+01:00', status: 'assessment', by: 'stf-principal-lekki', note: 'Entrance test booked.' }]),
    app(3, { campusId: 'cmp-lekki', levelSought: 'Nursery 2', child: { firstName: 'Ayomide', lastName: 'Ogunbiyi', dateOfBirth: '2021-12-05', sex: 'F' }, guardian: { fullName: 'Kunle Ogunbiyi', relationship: 'Father', phone: '+2347061128890', email: null }, previousSchool: 'Little Treasures Daycare', notes: null, status: 'applied' },
      '2026-11-24T14:05:00+01:00', []),
    app(4, { campusId: 'cmp-ikeja', levelSought: 'JSS 1', child: { firstName: 'Ireoluwa', lastName: 'Bamidele', dateOfBirth: '2015-02-11', sex: 'F' }, guardian: { fullName: 'Sade Bamidele', relationship: 'Mother', phone: '+2348125567890', email: 'sade.b@example.com' }, previousSchool: 'Corona Primary School', notes: 'Common Entrance next year; applying early for September 2027.', status: 'assessment', assessment: { date: '2026-11-18', time: '09:00', score: 72, remark: 'Strong in English; Mathematics fair.' } },
      '2026-10-30T09:15:00+01:00', [{ at: '2026-11-02T10:00:00+01:00', status: 'assessment', by: 'stf-principal-ikeja' }]),
    app(5, { campusId: 'cmp-ikeja', levelSought: 'SSS 1', stream: 'Commercial', child: { firstName: 'Daniel', lastName: 'Effiong', dateOfBirth: '2011-04-23', sex: 'M' }, guardian: { fullName: 'Grace Effiong', relationship: 'Mother', phone: '+2348034412233', email: 'grace.effiong@example.com' }, previousSchool: 'Unity Secondary School, Ikeja', notes: 'Transferring after JSS 3; BECE result attached at interview.', status: 'offered' },
      '2026-11-03T13:00:00+01:00', [{ at: '2026-11-10T11:00:00+01:00', status: 'offered', by: 'stf-principal-ikeja', note: 'Interview went well.' }]),
    app(6, { campusId: 'cmp-ikeja', levelSought: 'JSS 2', child: { firstName: 'Samuel', lastName: 'Ojo', dateOfBirth: '2013-09-30', sex: 'M' }, guardian: { fullName: 'Peter Ojo', relationship: 'Father', phone: '+2348057781122', email: null }, previousSchool: 'Bright Star College', notes: null, status: 'declined', decisionNote: 'No place in JSS 2 this term; added to the waiting list for September.', assessment: { date: '2026-10-21', time: '09:00', score: 58, remark: '' } },
      '2026-10-05T10:40:00+01:00', [{ at: '2026-10-07T09:00:00+01:00', status: 'assessment', by: 'stf-principal-ikeja' }, { at: '2026-10-23T15:00:00+01:00', status: 'declined', by: 'stf-principal-ikeja', note: 'No place in JSS 2 this term.' }]),
  ];


  // Student development (M13) ------------------------------------------------------------------------
  const [amara, obinna, ifeoma] = eze as [Student, Student, Student];
  const observations: Observation[] = [
    { id: 'obs-001', studentId: amara.id, authorId: 'stf-cg-n1a', category: 'Communication', context: 'Morning circle time', date: '2026-11-18', visibility: 'parents',
      description: 'Amara told the class about her weekend trip, speaking in full sentences and answering two questions from classmates.', nextStep: 'Invite her to lead the weather song on Fridays.',
      revisions: [] },
    { id: 'obs-002', studentId: obinna.id, authorId: 'stf-cg-p4b', category: 'Innovation and problem-solving', context: 'Basic Science project week', date: '2026-11-10', visibility: 'parents',
      description: 'Obinna designed a simple water filter from sand, charcoal and cotton wool, tested it twice and explained why the second version worked better.', nextStep: 'Encourage him to enter the Lagos schools science fair in February.',
      revisions: [{ at: '2026-11-10T15:00:00+01:00', by: 'stf-cg-p4b', description: 'Obinna built a water filter in the project week.', nextStep: '', visibility: 'staff' }] },
    { id: 'obs-003', studentId: ifeoma.id, authorId: 'stf-cg-j2a', category: 'Leadership', context: 'Class debate', date: '2026-11-05', visibility: 'parents',
      description: 'Ifeoma organised her team’s points, made sure every member spoke, and summed up calmly when time was short.', nextStep: 'Suggest her for the JSS debate club committee.',
      revisions: [] },
    { id: 'obs-004', studentId: ifeoma.id, authorId: 'stf-cg-j1a', category: 'Learning support', context: 'Mathematics lessons', date: '2026-11-20', visibility: 'staff',
      description: 'Ifeoma is finding word problems on fractions harder than calculation questions. She does better when she draws the problem first.', nextStep: 'Short drawing-first practice in the Tuesday clinic before the exams.',
      revisions: [] },
  ];
  const recognitionCategories: RecognitionCategory[] = [
    { id: 'rc-attendance', name: 'Consistent attendance', description: 'Present (or late with reason) every school day in the period.', kind: 'rule', rule: { attendanceMin: 100 }, visibility: 'private' },
    { id: 'rc-academic', name: 'Overall academic excellence', description: 'Continuous-assessment average of 80% or more, with attendance of at least 90%.', kind: 'rule', rule: { averageMin: 80, attendanceMin: 90 }, visibility: 'private' },
    { id: 'rc-improved', name: 'Most improved', description: 'CA average at least 10 points higher than last term’s report-card average.', kind: 'rule', rule: { improvementMin: 10 }, visibility: 'private' },
    { id: 'rc-leadership', name: 'Leadership', description: 'Nominated by a teacher for leading others well.', kind: 'nomination', visibility: 'school' },
    { id: 'rc-citizenship', name: 'Good citizenship', description: 'Nominated for kindness, honesty and helping the school community.', kind: 'nomination', visibility: 'school' },
    { id: 'rc-creative', name: 'Creative excellence', description: 'Nominated for outstanding work in art, music, drama or writing.', kind: 'nomination', visibility: 'school' },
    { id: 'rc-sports', name: 'Sports excellence', description: 'Nominated for effort and achievement in sport.', kind: 'nomination', visibility: 'school' },
  ];
  const recognitions: Recognition[] = [
    { id: 'rec-001', studentId: obinna.id, categoryId: 'rc-creative', term: 'Third Term 2025/2026', status: 'awarded', reason: 'Painted the backdrop for the end-of-year play.', proposedBy: 'stf-cg-p4b', decidedBy: 'stf-principal-lekki' },
    { id: 'rec-002', studentId: ifeoma.id, categoryId: 'rc-leadership', term: 'First Term 2026/2027', status: 'nominated', reason: 'Led her debate team and helped quieter members contribute.', proposedBy: 'stf-cg-j2a' },
  ];
  const portfolio: PortfolioItem[] = [
    { id: 'pf-001', studentId: obinna.id, kind: 'project', title: 'Sand-and-charcoal water filter', description: 'Basic Science project week: design, test and improve a water filter.', date: '2026-11-10', verifiedBy: 'stf-cg-p4b', consent: 'granted', consentBy: 'grd-chioma-eze', consentAt: '2026-11-12T19:00:00+01:00' },
    { id: 'pf-002', studentId: ifeoma.id, kind: 'competition', title: 'Lagos State Spelling Bee: zonal finalist', description: 'Represented the school at the Ikeja zonal round and reached the final.', date: '2026-10-22', verifiedBy: 'stf-principal-ikeja', consent: 'requested' },
    { id: 'pf-003', studentId: zainab.id, kind: 'certificate', title: 'Junior Engineers coding bootcamp', description: 'Completed a 6-week Python course run at school on Saturdays.', date: '2026-07-18', verifiedBy: 'stf-ict-ikeja', consent: 'not_requested' },
  ];


  // Boarding (M14): two houses at Ikeja; about four in ten secondary students board, Ifeoma Eze among them.
  const ikejaSecondary = active.filter((student) => student.campusId === 'cmp-ikeja');
  const boarders = ikejaSecondary.filter((student) => student.id === ifeoma.id || student.id === zainab.id || random() < 0.4);
  const houses: BoardingHouse[] = [
    { id: 'hse-amina', campusId: 'cmp-ikeja', name: 'Queen Amina House', sex: 'F', houseParentId: 'stf-housemother-ikeja', capacity: 40, studentIds: boarders.filter((boarder) => boarder.sex === 'F').map((boarder) => boarder.id) },
    { id: 'hse-crowther', campusId: 'cmp-ikeja', name: 'Ajayi Crowther House', sex: 'M', houseParentId: 'stf-housemaster-ikeja', capacity: 40, studentIds: boarders.filter((boarder) => boarder.sex === 'M').map((boarder) => boarder.id) },
  ];
  const away = houses[1]!.studentIds.find((id) => guardians.some((guardian) => guardian.id === `grd-${id}`))!; // a boy whose exeat ended yesterday and has not checked back in
  const exeats: Exeat[] = [
    { id: 'exe-001', studentId: ifeoma.id, guardianId: 'grd-chioma-eze', reason: 'Family wedding in Enugu.', leaveOn: '2026-11-27', returnOn: '2026-11-29', collector: { fullName: 'Chioma Eze', relationship: 'Mother', phone: '+2348031234567' }, status: 'requested', createdAt: '2026-11-24T20:10:00+01:00' },
    { id: 'exe-002', studentId: away, guardianId: `grd-${away}`, reason: 'Hospital appointment and weekend at home.', leaveOn: '2026-11-20', returnOn: '2026-11-24', collector: { fullName: guardians.find((guardian) => guardian.id === `grd-${away}`)!.fullName, relationship: guardians.find((guardian) => guardian.id === `grd-${away}`)!.relationship, phone: guardians.find((guardian) => guardian.id === `grd-${away}`)!.phone }, status: 'out', decidedBy: 'stf-principal-ikeja', departedAt: '2026-11-20T15:10:00+01:00', departureCheckedBy: 'stf-security-ikeja', createdAt: '2026-11-17T18:00:00+01:00' },
  ];
  const lastNight = addDays(DEMO_TODAY, -1);
  const rolls: BoardingRoll[] = houses.map((house, index) => ({
    id: `roll-${house.id}-${lastNight}-night`, houseId: house.id, date: lastNight, slot: 'night', takenBy: house.houseParentId, takenAt: `${lastNight}T21:0${index}:00+01:00`,
    entries: house.studentIds.map((studentId) => ({ studentId, status: studentId === away ? 'on_exeat' : 'present' })),
  }));
  const missingAlerts: MissingAlert[] = [
    { id: 'mis-001', studentId: houses[0]!.studentIds[1] ?? ifeoma.id, rollId: 'roll-hse-amina-2026-11-12-night', raisedAt: '2026-11-12T21:05:00+01:00', status: 'found',
      notified: [{ who: 'House mother', at: '2026-11-12T21:05:00+01:00' }, { who: 'Principal, Ikeja', at: '2026-11-12T21:05:00+01:00' }, { who: 'Parents', at: '2026-11-12T21:06:00+01:00' }],
      resolvedNote: 'Found in the sick bay with the school nurse; roll had not been updated.', resolvedBy: 'stf-housemother-ikeja', resolvedAt: '2026-11-12T21:18:00+01:00' },
  ];


  // CBT and ExamPrep (M15) ------------------------------------------------------------------------------
  const makeQuestion = (id: string, subject: string, level: string, topic: string, stem: string, options: string[], answer: number, explanation: string, authorId: string): Question => ({ id, kind: 'objective', subject, level, topic, stem, options, answer, marks: 1, explanation, authorId });
  const questions: Question[] = [
    makeQuestion('q-bs-01', 'Basic Science', 'JSS 2', 'Living things', 'Which part of a plant cell makes food using sunlight?', ['Nucleus', 'Chloroplast', 'Cell wall', 'Vacuole'], 1, 'Chloroplasts contain chlorophyll, which traps light for photosynthesis.', 'stf-cg-s2a'),
    makeQuestion('q-bs-02', 'Basic Science', 'JSS 2', 'Living things', 'Which of these is NOT a characteristic of living things?', ['Respiration', 'Growth', 'Rusting', 'Excretion'], 2, 'Rusting is a chemical change in iron, not a life process.', 'stf-cg-s2a'),
    makeQuestion('q-bs-03', 'Basic Science', 'JSS 2', 'Matter', 'Water changing to steam is an example of…', ['Condensation', 'Evaporation', 'Freezing', 'Melting'], 1, 'Liquid to gas by heating is evaporation (boiling).', 'stf-cg-s2a'),
    makeQuestion('q-bs-04', 'Basic Science', 'JSS 2', 'Matter', 'Which state of matter has a fixed shape?', ['Solid', 'Liquid', 'Gas', 'Plasma'], 0, 'Particles in a solid are held in fixed positions.', 'stf-cg-s2a'),
    makeQuestion('q-bs-05', 'Basic Science', 'JSS 2', 'Energy', 'The unit of energy is the…', ['Newton', 'Watt', 'Joule', 'Volt'], 2, 'Energy is measured in joules (J).', 'stf-cg-s2a'),
    makeQuestion('q-bs-06', 'Basic Science', 'JSS 2', 'Energy', 'A torch changes chemical energy into…', ['Light energy', 'Sound energy', 'Nuclear energy', 'Wind energy'], 0, 'The battery’s chemical energy becomes electrical, then light (and some heat).', 'stf-cg-s2a'),
    makeQuestion('q-bs-07', 'Basic Science', 'JSS 2', 'Living things', 'Which organ removes urea from the blood?', ['Heart', 'Lungs', 'Kidney', 'Stomach'], 2, 'The kidneys filter urea out of the blood into urine.', 'stf-cg-s2a'),
    makeQuestion('q-bs-08', 'Basic Science', 'JSS 2', 'Matter', 'Which of these is a mixture?', ['Salt', 'Air', 'Water', 'Oxygen'], 1, 'Air is a mixture of gases that are not chemically combined.', 'stf-cg-s2a'),
    makeQuestion('q-ma-01', 'Mathematics', 'SSS 3', 'Algebra', 'Solve 3x − 7 = 11.', ['x = 4', 'x = 6', 'x = 18/3 + 1', 'x = 3'], 1, '3x = 18, so x = 6.', 'stf-maths-ikeja'),
    makeQuestion('q-ma-02', 'Mathematics', 'SSS 3', 'Indices and logarithms', 'Evaluate log₁₀ 1000.', ['2', '3', '10', '100'], 1, '10³ = 1000, so the logarithm is 3.', 'stf-maths-ikeja'),
    makeQuestion('q-ma-03', 'Mathematics', 'SSS 3', 'Indices and logarithms', 'Simplify 2⁵ ÷ 2³.', ['2', '4', '8', '16'], 1, 'Subtract indices: 2² = 4.', 'stf-maths-ikeja'),
    makeQuestion('q-ma-04', 'Mathematics', 'SSS 3', 'Geometry', 'The sum of the interior angles of a hexagon is…', ['540°', '620°', '720°', '1080°'], 2, '(n − 2) × 180° = 4 × 180° = 720°.', 'stf-maths-ikeja'),
    makeQuestion('q-ma-05', 'Mathematics', 'SSS 3', 'Statistics', 'Find the median of 3, 8, 5, 10, 6.', ['5', '6', '6.4', '8'], 1, 'Ordered: 3, 5, 6, 8, 10; the middle value is 6.', 'stf-maths-ikeja'),
    makeQuestion('q-ma-06', 'Mathematics', 'SSS 3', 'Algebra', 'Factorise x² − 9.', ['(x − 3)²', '(x + 9)(x − 1)', '(x − 3)(x + 3)', 'x(x − 9)'], 2, 'Difference of two squares: a² − b² = (a − b)(a + b).', 'stf-maths-ikeja'),
    makeQuestion('q-ma-07', 'Mathematics', 'SSS 3', 'Statistics', 'A fair die is thrown once. The probability of a number greater than 4 is…', ['1/6', '1/3', '1/2', '2/3'], 1, 'Two outcomes (5 and 6) out of six: 2/6 = 1/3.', 'stf-maths-ikeja'),
    makeQuestion('q-ma-08', 'Mathematics', 'SSS 3', 'Geometry', 'A circle has radius 7 cm. Its circumference is (take π = 22/7)…', ['22 cm', '44 cm', '154 cm', '49 cm'], 1, '2πr = 2 × 22/7 × 7 = 44 cm.', 'stf-maths-ikeja'),
    makeQuestion('q-ma-09', 'Mathematics', 'SSS 3', 'Algebra', 'If y varies directly as x and y = 12 when x = 3, find y when x = 5.', ['15', '18', '20', '24'], 2, 'y = 4x, so y = 20.', 'stf-maths-ikeja'),
    makeQuestion('q-ma-10', 'Mathematics', 'SSS 3', 'Indices and logarithms', 'Evaluate 27^(2/3).', ['6', '9', '18', '3'], 1, 'Cube root of 27 is 3; 3² = 9.', 'stf-maths-ikeja'),
    makeQuestion('q-ma-11', 'Mathematics', 'SSS 3', 'Algebra', 'Solve for $x$: $x^2 - 5x + 6 = 0$', ['$x = 2$ or $x = 3$', '$x = -2$ or $x = -3$', '$x = 1$ or $x = 6$', '$x = -1$ or $x = 6$'], 0, 'Factorise: $(x - 2)(x - 3) = 0$.', 'stf-maths-ikeja'),
    // Fill-in-the-gap and theory questions for the JSS 2 Basic Science second CA test.
    { id: 'q-bs-09', kind: 'gap', subject: 'Basic Science', level: 'JSS 2', topic: 'Living things', stem: 'Green plants make their own food by a process called ___.', options: [], gapAnswers: [['photosynthesis']], marks: 1, explanation: 'Photosynthesis uses light energy to make food (glucose) from carbon dioxide and water.', authorId: 'stf-cg-s2a' },
    { id: 'q-bs-10', kind: 'gap', subject: 'Basic Science', level: 'JSS 2', topic: 'Energy', stem: 'The unit of force is the ___ and the unit of power is the ___.', options: [], gapAnswers: [['newton', 'N'], ['watt', 'W']], marks: 2, explanation: 'Force is measured in newtons (N); power in watts (W).', authorId: 'stf-cg-s2a' },
    { id: 'q-bs-11', kind: 'theory', subject: 'Basic Science', level: 'JSS 2', topic: 'Living things', stem: '**Define** respiration, and state ==two== differences between respiration and photosynthesis.', options: [], markingGuide: '1 mark: release of energy from food in living cells. 2 marks for each difference, e.g. respiration releases energy and photosynthesis stores it; respiration uses oxygen and photosynthesis gives it off; respiration happens in all living cells, photosynthesis only in green parts of plants.', marks: 5, explanation: '', authorId: 'stf-cg-s2a' },
  ];
  const examDevices: ExamDevice[] = Array.from({ length: 16 }, (_, index) => ({ id: `dev-ikj-${pad(index + 1, 2)}`, label: `CBT room, desk ${index + 1}`, campusId: 'cmp-ikeja', enrolledAt: '2026-09-10T10:00:00+01:00', token: `desk-ikj-${pad(index + 1, 2)}-${Math.floor(random() * 2 ** 40).toString(36)}` }));
  const papers: ExamPaper[] = [
    { id: 'pap-bs-j2', title: 'Basic Science mid-term CBT', subject: 'Basic Science', classGroupId: 'cg-j2a', kind: 'school_exam', questionIds: questions.filter((question) => question.subject === 'Basic Science' && question.kind === 'objective').map((question) => question.id), durationMinutes: 20, review: { enabled: true, durationMinutes: 10, detail: 'per_question_correctness' }, shuffle: true, status: 'approved', authorId: 'stf-cg-s2a', approvedBy: 'stf-vpacad-ikeja', approvedAt: '2026-11-16T14:00:00+01:00' },
    { id: 'pap-jamb-ma', title: 'JAMB UTME Mathematics mock', subject: 'Mathematics', classGroupId: 'cg-s3a', kind: 'examprep', board: 'JAMB', questionIds: questions.filter((question) => question.subject === 'Mathematics').map((question) => question.id), durationMinutes: 25, review: { enabled: true, durationMinutes: 15, detail: 'correct_answers_and_explanations' }, shuffle: true, status: 'approved', authorId: 'stf-maths-ikeja', approvedBy: 'stf-vpacad-ikeja', approvedAt: '2026-11-20T12:00:00+01:00' },
    // Waiting for the VP (academics) to approve: objective, fill-in-the-gap and theory questions; counts towards the 2nd CA.
    {
      id: 'pap-bs-ca2', title: 'Basic Science second CA test', subject: 'Basic Science', classGroupId: 'cg-j2a', kind: 'school_exam', countsTowards: 'ca2',
      questionIds: ['q-bs-01', 'q-bs-03', 'q-bs-05', 'q-bs-07', 'q-bs-08', 'q-bs-09', 'q-bs-10', 'q-bs-11'], durationMinutes: 30, review: { enabled: true, durationMinutes: 10, detail: 'correct_answers_and_explanations' }, shuffle: true,
      status: 'submitted', authorId: 'stf-cg-s2a',
    },
  ];
  // Times: the past sitting ran last Friday; the live mock started at 10:00 today (the demo's exam clock starts at 10:05).
  const at = (date: string, hoursMinutes: string) => `${date}T${hoursMinutes}:00+01:00`;
  const jss2Students = active.filter((student) => student.classGroupId === 'cg-j2a');
  const sss3Students = active.filter((student) => student.classGroupId === 'cg-s3a');
  const sittings: ExamSitting[] = [
    { id: 'sit-001', paperId: 'pap-bs-j2', campusId: 'cmp-ikeja', scheduledStart: at('2026-11-20', '09:00'), entryClosesAt: at('2026-11-20', '09:10'), hardCloseAt: at('2026-11-20', '09:35'), closedAt: at('2026-11-20', '09:31'), candidateIds: jss2Students.map((student) => student.id), password: 'BSCI-2011', scheduledBy: 'stf-vpacad-ikeja', resultsReleased: true },
    { id: 'sit-003', paperId: 'pap-bs-j2', campusId: 'cmp-ikeja', scheduledStart: at('2026-11-26', '09:00'), entryClosesAt: at('2026-11-26', '09:10'), hardCloseAt: at('2026-11-26', '09:35'), candidateIds: jss2Students.map((student) => student.id), password: 'BSCI-2611', scheduledBy: 'stf-cg-j1a', resultsReleased: false, mode: 'cloud' },
    { id: 'sit-002', paperId: 'pap-jamb-ma', campusId: 'cmp-ikeja', scheduledStart: at(DEMO_TODAY, '10:00'), entryClosesAt: at(DEMO_TODAY, '10:15'), hardCloseAt: at(DEMO_TODAY, '10:40'), candidateIds: sss3Students.map((student) => student.id), password: 'JAMB-MATHS-25', scheduledBy: 'stf-cg-j1a', resultsReleased: false },
  ];
  const attempts: ExamAttempt[] = [];
  jss2Students.forEach((student, index) => {
    const paperQuestions = questions.filter((question) => question.subject === 'Basic Science' && question.kind === 'objective');
    const answers: Record<string, number> = {};
    for (const question of paperQuestions) answers[question.id] = random() < (ability.get(student.id) ?? 0.6) ? question.answer! : (question.answer! + 1 + Math.floor(random() * 3)) % 4;
    const start = at('2026-11-20', `09:0${index % 5}`);
    attempts.push({
      id: `att-001-${student.id}`, sittingId: 'sit-001', studentId: student.id, state: 'closed', deviceId: examDevices[index]!.id, startedAt: start, startedBy: 'stf-cg-s2a', extensionSeconds: 0,
      deadlineAt: new Date(Date.parse(start) + 20 * 60_000).toISOString(), submittedAt: at('2026-11-20', '09:1' + (5 + (index % 5))), order: shuffled(paperQuestions.map((question) => question.id), `att-001-${student.id}`),
      answers, lateAnswers: 0, reviewOpensAt: at('2026-11-20', '09:31'), reviewClosesAt: at('2026-11-20', '09:41'), closedAt: at('2026-11-20', '09:41'), closeReason: 'review_expired',
    });
  });
  sss3Students.slice(0, 3).forEach((student, index) => {
    const paperQuestions = questions.filter((question) => question.subject === 'Mathematics');
    const start = at(DEMO_TODAY, `10:0${index + 1}`);
    attempts.push({
      id: `att-002-${student.id}`, sittingId: 'sit-002', studentId: student.id, state: 'in_progress', deviceId: examDevices[index]!.id, startedAt: start, startedBy: 'stf-maths-ikeja', extensionSeconds: 0,
      deadlineAt: new Date(Date.parse(start) + 25 * 60_000).toISOString(), order: shuffled(paperQuestions.map((question) => question.id), `att-002-${student.id}`),
      answers: Object.fromEntries(paperQuestions.slice(0, 2 + index).map((question) => [question.id, question.answer!])), lateAnswers: 0,
    });
  });
  const hallServers: ExamHallServer[] = [{ id: 'hall-ikj', campusId: 'cmp-ikeja', name: 'Ikeja CBT room server', internet: 'online', lastSyncAt: at(DEMO_TODAY, '07:00'), clockOffsetMs: 3_400 }];
  const examAudit: ExamAuditEvent[] = attempts.filter((attempt) => attempt.startedAt).map((attempt) => ({ at: attempt.startedAt!, sittingId: attempt.sittingId, attemptId: attempt.id, actor: attempt.startedBy!, action: 'attempt.started', detail: `Device ${attempt.deviceId}; identity confirmed in person` }));


  // Record transfers (M16): one incoming from another Nurtura school, waiting for this school to accept.
  const nurturaSchools: NurturaSchool[] = [
    { code: 'GFA-ABJ', name: 'Greenfield Academy', city: 'Abuja' },
    { code: 'RKS-PHC', name: 'Royal Kids School', city: 'Port Harcourt' },
    { code: 'HCS-IBD', name: 'Heritage College', city: 'Ibadan' },
  ];
  const transfers: RecordTransfer[] = [
    {
      id: 'trf-001', direction: 'incoming', otherSchool: nurturaSchools[1]!, include: { reportCards: true, attendance: true, development: false, portfolio: true }, status: 'received', createdAt: '2026-11-21T11:00:00+01:00',
      received: {
        child: { firstName: 'Chiamaka', lastName: 'Obi', dateOfBirth: '2016-03-09', sex: 'F' }, guardian: { fullName: 'Ngozi Obi', relationship: 'Mother', phone: '+2348067788990', email: 'ngozi.obi@example.com' }, levelSought: 'Primary 5',
        summary: ['Report cards: Primary 3 and Primary 4 (6 terms)', 'Attendance: 96% last session', 'Portfolio: “Rivers State Art Competition, 2nd place” (parent agreed to share)'],
      },
    },
  ];
  const passkeys: Passkey[] = [{ id: 'pk-001', staffId: 'stf-proprietor', label: 'iPhone (Face ID)', createdAt: '2026-10-02T09:00:00+01:00', lastUsedAt: '2026-11-25T07:40:00+01:00' }];


  // Opportunity Network (M17) ------------------------------------------------------------------------------
  const organisers: Organiser[] = [
    { id: 'org-lsmoe', name: 'Lagos State Ministry of Basic and Secondary Education', kind: 'Government', verified: true, verifiedOn: '2026-08-01', safeguardingContact: 'safeguarding@lagos-edu.example' },
    { id: 'org-nmc', name: 'National Mathematical Centre', kind: 'Government', verified: true, verifiedOn: '2026-08-12', safeguardingContact: 'olympiad@nmc.example' },
    { id: 'org-yin', name: 'Young Innovators Nigeria', kind: 'Non-profit', verified: true, verifiedOn: '2026-09-03', safeguardingContact: 'safeguarding@younginnovators.example' },
    { id: 'org-jcl', name: 'Junior Chef Lagos', kind: 'Business', verified: true, verifiedOn: '2026-10-10', safeguardingContact: 'welfare@juniorchef.example' },
    { id: 'org-lsfa', name: 'Lagos State Sports Commission', kind: 'Government', verified: true, verifiedOn: '2026-08-20', safeguardingContact: 'childwelfare@lagossports.example' },
    { id: 'org-mus', name: 'MUSON Centre', kind: 'Non-profit', verified: true, verifiedOn: '2026-09-01', safeguardingContact: 'safeguarding@muson.example' },
    { id: 'org-lit', name: 'Lagos Children’s Book Festival', kind: 'Non-profit', verified: true, verifiedOn: '2026-09-15', safeguardingContact: 'welfare@lcbf.example' },
    { id: 'org-ja', name: 'Junior Achievement Nigeria', kind: 'Non-profit', verified: true, verifiedOn: '2026-08-28', safeguardingContact: 'safeguarding@jan.example' },
    { id: 'org-unilag', name: 'University of Lagos, Faculty of Arts', kind: 'University', verified: true, verifiedOn: '2026-10-02', safeguardingContact: 'outreach@unilag.example' },
  ];
  const opportunities: Opportunity[] = [
    { id: 'opp-000', organiserId: 'org-lsmoe', title: 'Lagos State Spelling Bee 2026', category: 'Academic competition', description: 'Zonal rounds in October; state final in November.', ageMin: 10, ageMax: 15, levels: ['JSS 1', 'JSS 2', 'JSS 3'], geography: { scope: 'state', state: 'Lagos' }, deadline: '2026-10-01', eventDate: '2026-10-22', venue: 'Zonal centres', cost: 'Free', consentRequired: true, documents: ['Parent consent'], status: 'published', reports: [] },
    { id: 'opp-001', organiserId: 'org-lsmoe', title: 'Lagos State Schools Science Fair 2027', category: 'STEM and coding', description: 'Teams of two present a working science project to judges. Projects must be the pupils’ own work.', ageMin: 9, ageMax: 15, levels: ['Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3'], geography: { scope: 'state', state: 'Lagos' }, deadline: '2027-01-29', eventDate: '2027-02-20', venue: 'Tafawa Balewa Square, Lagos Island', cost: 'Free', consentRequired: true, documents: ['Project summary (one page)', 'Parent consent'], status: 'published', reports: [] },
    { id: 'opp-002', organiserId: 'org-nmc', title: 'National Mathematics Olympiad (Junior)', category: 'Academic competition', description: 'First round is a written paper taken at an approved centre in each state.', ageMin: 10, ageMax: 15, levels: ['JSS 1', 'JSS 2', 'JSS 3'], geography: { scope: 'national' }, deadline: '2026-12-18', eventDate: '2027-01-23', venue: 'State centres (Lagos: Yaba)', cost: '₦2,000 registration per student, paid by the school', consentRequired: true, documents: ['Parent consent'], status: 'published', reports: [] },
    { id: 'opp-003', organiserId: 'org-jcl', title: 'Junior Chef Lagos Cook-off', category: 'Culinary', description: 'Cook a Nigerian main dish in 60 minutes with ingredients provided. Supervised kitchens; no knives for under-14s.', ageMin: 12, ageMax: 17, levels: ['JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'], geography: { scope: 'lga', state: 'Lagos', lga: 'Ikeja' }, deadline: '2026-12-10', eventDate: '2027-01-16', venue: 'Ikeja City Mall events hall', cost: 'Free; ingredients and aprons provided', consentRequired: true, documents: ['Parent consent', 'Allergy information (to the school only)'], status: 'published', reports: [] },
    { id: 'opp-004', organiserId: 'org-yin', title: 'Easter Coding Bootcamp: scholarships', category: 'Holiday programme', description: 'Two-week in-person Python and web course for senior students. Twenty full scholarships.', ageMin: 14, ageMax: 19, levels: ['SSS 1', 'SSS 2', 'SSS 3'], geography: { scope: 'state', state: 'Lagos' }, deadline: '2027-02-28', eventDate: '2027-04-06', venue: 'Yaba, Lagos', cost: 'Free for scholarship holders; otherwise ₦45,000', consentRequired: true, documents: ['Short statement by the student, collected by the school'], status: 'published', reports: [] },
    { id: 'opp-006', organiserId: 'org-lsfa', title: 'Lagos Schools Inter-house Athletics Championship', category: 'Sports', description: 'Track events (60 m to 400 m, relays) and long jump, in age groups. Schools enter up to four athletes per event. First aid and water on site.', ageMin: 8, ageMax: 17, levels: ['Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'], geography: { scope: 'state', state: 'Lagos' }, deadline: '2027-01-22', eventDate: '2027-02-27', venue: 'Teslim Balogun Stadium, Surulere', cost: 'Free; transport by the school', consentRequired: true, documents: ['Parent consent', 'Fitness declaration signed by a parent'], status: 'published', reports: [] },
    { id: 'opp-007', organiserId: 'org-lsfa', title: 'Under-12 Five-a-side Football Cup', category: 'Sports', description: 'Mixed and girls’ divisions. Each school brings one squad of up to eight players and a staff coach.', ageMin: 8, ageMax: 12, levels: ['Primary 3', 'Primary 4', 'Primary 5', 'Primary 6'], geography: { scope: 'lga', state: 'Lagos', lga: 'Eti-Osa' }, deadline: '2026-12-12', eventDate: '2027-01-30', venue: 'Lekki Phase 1 mini-stadium', cost: 'Free', consentRequired: true, documents: ['Parent consent'], status: 'published', reports: [] },
    { id: 'opp-008', organiserId: 'org-jcl', title: 'Little Chefs Junior Cook-off', category: 'Culinary', description: 'No-heat recipes for younger children: sandwiches, fruit salad and zobo. Adults handle any cutting. Parents may watch.', ageMin: 7, ageMax: 11, levels: ['Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6'], geography: { scope: 'lga', state: 'Lagos', lga: 'Eti-Osa' }, deadline: '2027-01-15', eventDate: '2027-02-13', venue: 'The Palms, Lekki', cost: 'Free; ingredients provided', consentRequired: true, documents: ['Parent consent', 'Allergy information (to the school only)'], status: 'published', reports: [] },
    { id: 'opp-009', organiserId: 'org-lit', title: 'Lagos Children’s Spelling Bee 2027', category: 'Spelling and writing', description: 'School rounds in January, zonal rounds in February, state final in March. Word lists are published in advance.', ageMin: 8, ageMax: 13, levels: ['Primary 4', 'Primary 5', 'Primary 6', 'JSS 1'], geography: { scope: 'state', state: 'Lagos' }, deadline: '2027-01-08', eventDate: '2027-02-06', venue: 'Zonal centres across Lagos', cost: 'Free', consentRequired: true, documents: ['Parent consent'], status: 'published', reports: [] },
    { id: 'opp-010', organiserId: 'org-lit', title: 'Young Writers’ Short Story Prize', category: 'Spelling and writing', description: 'An original story of up to 1,500 words on the theme “Home”. Winning stories are published in an anthology.', ageMin: 11, ageMax: 18, levels: ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'], geography: { scope: 'national' }, deadline: '2027-02-15', eventDate: '2027-03-20', venue: 'Online submission; prize-giving in Lagos', cost: 'Free', consentRequired: true, documents: ['The story', 'Parent consent to publish'], status: 'published', reports: [] },
    { id: 'opp-011', organiserId: 'org-mus', title: 'Children’s Choir and Talking Drum Festival', category: 'Music', description: 'School choirs perform one Nigerian folk song and one piece of their choice. A separate category for talking drum and percussion.', ageMin: 6, ageMax: 15, levels: ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3'], geography: { scope: 'state', state: 'Lagos' }, deadline: '2027-02-05', eventDate: '2027-03-13', venue: 'MUSON Centre, Onikan', cost: '₦5,000 per choir, waived for schools that ask', consentRequired: true, documents: ['Parent consent (photographs and recording)'], status: 'published', reports: [] },
    { id: 'opp-012', organiserId: 'org-lsmoe', title: 'Little Artists Colouring and Craft Day', category: 'Arts and culture', description: 'A relaxed morning of colouring, bead-making and Adire tie-and-dye for the youngest children, with their own teachers present.', ageMin: 3, ageMax: 7, levels: ['Nursery 1', 'Nursery 2', 'Nursery 3', 'Primary 1'], geography: { scope: 'lga', state: 'Lagos', lga: 'Eti-Osa' }, deadline: '2027-01-20', eventDate: '2027-02-18', venue: 'Eti-Osa LGA hall, Ikota', cost: 'Free; materials provided', consentRequired: true, documents: ['Parent consent'], status: 'published', reports: [] },
    { id: 'opp-013', organiserId: 'org-unilag', title: 'Inter-school Debate Championship', category: 'Debate and public speaking', description: 'Teams of three debate current-affairs motions in British Parliamentary style. Coaching session for teachers in January.', ageMin: 12, ageMax: 18, levels: ['JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'], geography: { scope: 'state', state: 'Lagos' }, deadline: '2027-01-29', eventDate: '2027-03-06', venue: 'University of Lagos, Akoka', cost: 'Free', consentRequired: true, documents: ['Parent consent'], status: 'published', reports: [] },
    { id: 'opp-014', organiserId: 'org-unilag', title: 'Nigerian Cultural Drama Festival', category: 'Arts and culture', description: 'Schools stage a 15-minute play drawn from a Nigerian folk tale, in English or a Nigerian language.', ageMin: 10, ageMax: 18, levels: ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'], geography: { scope: 'state', state: 'Lagos' }, deadline: '2027-02-12', eventDate: '2027-03-27', venue: 'Arts Theatre, University of Lagos', cost: 'Free', consentRequired: true, documents: ['Parent consent (photographs and recording)'], status: 'published', reports: [] },
    { id: 'opp-015', organiserId: 'org-ja', title: 'Company of the Year: Student Enterprise Challenge', category: 'Entrepreneurship', description: 'Teams run a small real business for one term with a volunteer mentor, then pitch to judges. Profits go to the team’s chosen charity.', ageMin: 13, ageMax: 18, levels: ['SSS 1', 'SSS 2'], geography: { scope: 'national' }, deadline: '2027-01-15', eventDate: '2027-05-22', venue: 'Lagos final; mentoring at school', cost: 'Free', consentRequired: true, documents: ['Parent consent'], status: 'published', reports: [] },
    { id: 'opp-016', organiserId: 'org-lsfa', title: 'Junior Chess Open', category: 'Sports', description: 'Rapid chess, seven rounds in one day. Beginners welcome; a short rules session opens the day.', ageMin: 7, ageMax: 16, levels: ['Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1'], geography: { scope: 'state', state: 'Lagos' }, deadline: '2026-12-18', eventDate: '2027-01-23', venue: 'Lagos Country Club, Ikeja', cost: '₦1,500 per player', consentRequired: true, documents: ['Parent consent'], status: 'published', reports: [] },
    { id: 'opp-005', organiserId: 'org-yin', title: 'Abuja Robotics Day', category: 'STEM and coding', description: 'One-day robotics showcase.', ageMin: 12, ageMax: 17, levels: ['JSS 3', 'SSS 1', 'SSS 2'], geography: { scope: 'state', state: 'FCT' }, deadline: '2027-01-10', eventDate: '2027-02-01', venue: 'Abuja', cost: 'Free', consentRequired: true, documents: [], status: 'published', reports: [] },
  ];
  const j2Other = active.find((student) => student.classGroupId === 'cg-j2a' && student.id !== ifeoma.id)!;
  const nominations: Nomination[] = [
    { id: 'nom-000', opportunityId: 'opp-000', studentId: ifeoma.id, nominatedBy: 'stf-cg-j2a', reason: 'Top speller in JSS 2.', status: 'submitted', consentBy: 'grd-chioma-eze', consentAt: '2026-09-20T18:00:00+01:00', submittedAt: '2026-09-22T09:00:00+01:00', outcome: { result: 'finalist', note: 'Reached the Ikeja zonal final.', addedToPortfolio: true } },
    { id: 'nom-00b', opportunityId: 'opp-000', studentId: j2Other.id, nominatedBy: 'stf-cg-j2a', reason: 'Strong reader and speller.', status: 'submitted', consentBy: `grd-${j2Other.id}`, consentAt: '2026-09-21T18:00:00+01:00', submittedAt: '2026-09-22T09:00:00+01:00' },
    { id: 'nom-001', opportunityId: 'opp-001', studentId: obinna.id, nominatedBy: 'stf-cg-p4b', reason: 'Built and improved a working water filter in project week.', status: 'awaiting_consent' },
    { id: 'nom-002', opportunityId: 'opp-002', studentId: ifeoma.id, nominatedBy: 'stf-cg-j1a', reason: 'Consistently strong in problem-solving; keen to compete.', status: 'submitted', consentBy: 'grd-chioma-eze', consentAt: '2026-11-15T19:00:00+01:00', submittedAt: '2026-11-16T10:00:00+01:00' },
  ];
  // Interest, sharing and teacher discussion: one opportunity at each stage of the flow.
  const debater = active.find((student) => student.classGroupId === 'cg-s1a')!;
  nominations.push({ id: 'nom-003', opportunityId: 'opp-013', studentId: debater.id, nominatedBy: 'stf-english-ikeja', reason: 'Speaks clearly and argues from evidence in our class debates.', status: 'suggested' });
  const shared = (id: string, opportunityId: string, campusId: string, markedBy: string, head: string, sharedWith: string[], brief: string, timestamp: string): OpportunityInterest =>
    ({ id, opportunityId, campusId, markedBy, markedAt: timestamp, sharedWith, sharedBy: head, sharedAt: timestamp, brief, discussion: [] });
  const opportunityInterests: OpportunityInterest[] = [
    shared('oi-000', 'opp-000', 'cmp-ikeja', 'stf-principal-ikeja', 'stf-principal-ikeja', ['stf-cg-j2a'], 'Who are our strongest spellers in JSS?', '2026-09-15T09:00:00+01:00'),
    shared('oi-001', 'opp-001', 'cmp-lekki', 'stf-proprietor', 'stf-principal-lekki', ['stf-cg-p4b', 'stf-cg-p5a'], 'Any Primary 4–6 pupils with a project they are proud of?', '2026-11-02T08:30:00+01:00'),
    shared('oi-002', 'opp-002', 'cmp-ikeja', 'stf-proprietor', 'stf-principal-ikeja', ['stf-cg-j1a'], 'Please suggest JSS pupils who enjoy hard problems.', '2026-11-09T08:30:00+01:00'),
    {
      ...shared('oi-013', 'opp-013', 'cmp-ikeja', 'stf-principal-ikeja', 'stf-principal-ikeja', ['stf-english-ikeja', 'stf-cg-s1a'], 'We can send one team of three. Who should represent us?', '2026-11-20T09:00:00+01:00'),
      discussion: [
        { by: 'stf-english-ikeja', at: '2026-11-23T13:10:00+01:00', text: 'I have suggested one SSS 1 student. Two more strong speakers are in SSS 2; I will ask their form teacher.' },
        { by: 'stf-cg-s1a', at: '2026-11-24T08:05:00+01:00', text: 'Agreed on the SSS 1 pick. Happy to coach the team after school on Thursdays.' },
      ],
    },
    // Marked by the proprietor; the head mistress has not yet shared it with teachers.
    { id: 'oi-012', opportunityId: 'opp-012', campusId: 'cmp-lekki', markedBy: 'stf-proprietor', markedAt: '2026-11-25T18:00:00+01:00', sharedWith: [], discussion: [] },
  ];


  // Library and inventory (M20) -----------------------------------------------------------------------------
  const makeBook = (id: string, campusId: string, title: string, author: string, isbn: string, category: string, copies: number): Book => ({ id, campusId, title, author, isbn, category, copies });
  const books: Book[] = [
    makeBook('bk-001', 'cmp-ikeja', 'Things Fall Apart', 'Chinua Achebe', '9780385474542', 'Literature', 6),
    makeBook('bk-002', 'cmp-ikeja', 'New General Mathematics for SSS 3', 'M. F. Macrae et al.', '9781292197890', 'Mathematics', 10),
    makeBook('bk-003', 'cmp-ikeja', 'Purple Hibiscus', 'Chimamanda Ngozi Adichie', '9781616202415', 'Literature', 4),
    makeBook('bk-004', 'cmp-ikeja', 'Basic Science for JSS 2', 'STAN', '9789780813211', 'Science', 12),
    makeBook('bk-005', 'cmp-ikeja', 'The Lion and the Jewel', 'Wole Soyinka', '9780192113412', 'Literature', 3),
    makeBook('bk-006', 'cmp-lekki', 'Eze Goes to School', 'Onuora Nzekwu', '9789781671063', 'Readers', 8),
    makeBook('bk-007', 'cmp-lekki', 'The Drummer Boy', 'Cyprian Ekwensi', '9789781292343', 'Readers', 5),
    makeBook('bk-008', 'cmp-lekki', 'My First Book of Numbers', 'Lantern Books', '9789781320015', 'Early years', 10),
  ];
  const ikejaKids = active.filter((student) => student.campusId === 'cmp-ikeja');
  const loans: Loan[] = [
    { id: 'ln-001', bookId: 'bk-001', borrower: { kind: 'student', id: ifeoma.id }, issuedOn: '2026-11-16', dueOn: '2026-11-30', issuedBy: 'stf-english-ikeja' },
    { id: 'ln-002', bookId: 'bk-003', borrower: { kind: 'student', id: ikejaKids[3]!.id }, issuedOn: '2026-11-02', dueOn: '2026-11-16', issuedBy: 'stf-english-ikeja' },
    { id: 'ln-003', bookId: 'bk-002', borrower: { kind: 'staff', id: 'stf-maths-ikeja' }, issuedOn: '2026-09-15', dueOn: '2026-12-18', issuedBy: 'stf-english-ikeja' },
    { id: 'ln-004', bookId: 'bk-005', borrower: { kind: 'student', id: ikejaKids[8]!.id }, issuedOn: '2026-10-20', dueOn: '2026-11-03', returnedOn: '2026-11-02', issuedBy: 'stf-english-ikeja' },
    { id: 'ln-005', bookId: 'bk-006', borrower: { kind: 'student', id: obinna.id }, issuedOn: '2026-11-20', dueOn: '2026-12-04', issuedBy: 'stf-cg-p4b' },
  ];
  const makeInventoryItem = (id: string, campusId: string, name: string, category: InventoryItem['category'], unit: string, quantity: number, reorderLevel: number): InventoryItem => ({ id, campusId, name, category, unit, quantity, reorderLevel });
  const inventory: InventoryItem[] = [
    makeInventoryItem('inv-001', 'cmp-lekki', 'Exercise books (40 leaves)', 'Stationery', 'books', 420, 200),
    makeInventoryItem('inv-002', 'cmp-lekki', 'Crayons (box of 12)', 'Stationery', 'boxes', 18, 40),
    makeInventoryItem('inv-003', 'cmp-lekki', 'Liquid soap', 'Cleaning', 'litres', 12, 20),
    makeInventoryItem('inv-004', 'cmp-ikeja', 'Test tubes', 'Science lab', 'pieces', 140, 60),
    makeInventoryItem('inv-005', 'cmp-ikeja', 'Dilute hydrochloric acid', 'Science lab', 'litres', 3, 5),
    makeInventoryItem('inv-006', 'cmp-ikeja', 'Footballs', 'Sports', 'balls', 9, 6),
    makeInventoryItem('inv-007', 'cmp-ikeja', 'Printer toner', 'ICT', 'cartridges', 2, 3),
    makeInventoryItem('inv-008', 'cmp-ikeja', 'Rice (50 kg bag)', 'Kitchen', 'bags', 14, 8),
  ];
  const stockMovements: StockMovement[] = [
    { id: 'mv-001', itemId: 'inv-001', kind: 'out', quantity: 80, note: 'Primary 5A, First Term', by: 'stf-admin-lekki', at: '2026-11-10T09:00:00+01:00' },
    { id: 'mv-002', itemId: 'inv-008', kind: 'in', quantity: 10, note: 'Delivery, invoice 4471', by: 'stf-principal-ikeja', at: '2026-11-18T14:00:00+01:00' },
  ];


  // Transport (M21) ------------------------------------------------------------------------------------------
  const routes: BusRoute[] = [
    { id: 'rt-lek-1', campusId: 'cmp-lekki', name: 'Ajah – Lekki Phase 1', vehicle: 'Bus LEK-01 (Toyota Coaster, KJA 412 XB)', driverId: 'stf-driver-lekki', capacity: 26,
      stops: [{ name: 'Abraham Adesanya roundabout', pickupAt: '06:40', dropAt: '15:20' }, { name: 'Ikota (VGC gate)', pickupAt: '06:55', dropAt: '15:05' }, { name: 'Admiralty Way', pickupAt: '07:15', dropAt: '14:45' }] },
    { id: 'rt-lek-2', campusId: 'cmp-lekki', name: 'Ikoyi – Victoria Island', vehicle: 'Bus LEK-02 (Toyota Hiace, LND 218 AA)', driverId: 'stf-driver2-lekki', capacity: 14,
      stops: [{ name: 'Falomo roundabout', pickupAt: '06:50', dropAt: '15:15' }, { name: 'Adeola Odeku', pickupAt: '07:05', dropAt: '15:00' }] },
  ];
  const lekkiKids = active.filter((student) => student.campusId === 'cmp-lekki');
  const riders: RouteRider[] = [
    { studentId: amara.id, routeId: 'rt-lek-1', stop: 'Admiralty Way' },
    { studentId: obinna.id, routeId: 'rt-lek-1', stop: 'Admiralty Way' },
    { studentId: p4bStudent.id, routeId: 'rt-lek-1', stop: 'Admiralty Way' },
    ...lekkiKids.filter((student) => ![amara.id, obinna.id, p4bStudent.id].includes(student.id) && random() < 0.18).map((student, index) => ({ studentId: student.id, routeId: index % 3 === 2 ? 'rt-lek-2' : 'rt-lek-1', stop: index % 3 === 2 ? 'Falomo roundabout' : index % 2 ? 'Ikota (VGC gate)' : 'Abraham Adesanya roundabout' })),
  ];
  const tripLogs: TripLog[] = routes.map((route) => {
    const onRoute = riders.filter((rider) => rider.routeId === route.id);
    return {
      id: `trip-${route.id}-${DEMO_TODAY}-am`, routeId: route.id, date: DEMO_TODAY, leg: 'morning', recordedBy: route.driverId,
      entries: onRoute.map((routeRider, index) => ({ studentId: routeRider.studentId, status: (index === 3 ? 'not_boarded' : 'boarded') as TripStatus, at: `${DEMO_TODAY}T${route.stops.find((stop) => stop.name === routeRider.stop)!.pickupAt}:00+01:00` })),
      parentsNotified: onRoute.length,
    };
  });


  // Improvement plan and regional cell (M24) -------------------------------------------------------------------
  const improvementPlans: ImprovementPlan[] = [
    {
      id: 'plan-2026', title: 'School improvement plan', period: '2026/2027 session',
      goals: [
        { id: 'g1', area: 'Attendance', measure: 'attendance', baseline: 91.5, target: 95, actions: [
          { id: 'a1', text: 'Call home on the first day of any unexplained absence', owner: 'stf-principal-lekki', due: '2026-10-01', done: true },
          { id: 'a2', text: 'Termly recognition for consistent attendance', owner: 'stf-principal-ikeja', due: '2026-12-11', done: false },
        ] },
        { id: 'g2', area: 'Learning', measure: 'ca_average', baseline: 64, target: 70, actions: [
          { id: 'a3', text: 'Weekly lesson-plan review for every teacher', owner: 'stf-principal-ikeja', due: '2026-10-15', done: true },
          { id: 'a4', text: 'Tuesday Mathematics clinic for JSS', owner: 'stf-cg-j1a', due: '2026-11-30', done: false },
        ] },
        { id: 'g3', area: 'Finances', measure: 'fees_collected', baseline: 62, target: 85, actions: [
          { id: 'a5', text: 'Bank-statement matching every Friday', owner: 'stf-bursar', due: '2026-11-27', done: false },
        ] },
      ],
    },
  ];
  const regionalCells: RegionalCell[] = [{ id: 'cell-lagos', name: 'Lagos Island and Mainland cell', schools: 7, optedIn: false, medians: { attendance: 92.8, ca_average: 63.4, fees_collected: 71 } }];

  // Meeting requests (M11): one waiting for the teacher, one confirmed.
  const meetings: MeetingRequest[] = [
    {
      id: 'mtg-001', studentId: eze[0]!.id, guardianId: 'grd-chioma-eze', staffId: 'stf-cg-n1a', reason: 'To talk about Amara’s settling in and her reading progress.', mode: 'in_person',
      slots: [{ date: '2026-11-27', time: '15:00' }, { date: '2026-11-30', time: '15:30' }], status: 'requested', createdAt: '2026-11-24T18:30:00+01:00',
    },
    {
      id: 'mtg-002', studentId: j1aStudent.id, guardianId: `grd-${j1aStudent.id}`, staffId: 'stf-cg-j1a', reason: 'Exam preparation plan for Mathematics.', mode: 'phone',
      slots: [{ date: '2026-11-26', time: '14:30' }], status: 'confirmed', confirmedSlot: { date: '2026-11-26', time: '14:30' }, responseNote: 'I will call you on the number we have.', createdAt: '2026-11-23T12:00:00+01:00', respondedAt: '2026-11-23T16:10:00+01:00',
    },
  ];
  // Adult-student accounts: only Zainab's is active; none exists for anyone under 18.
  const accounts: StudentAccount[] = [
    {
      studentId: zainab.id, loginId: zainab.nurturaId, status: 'active', activatedAt: '2026-10-06T11:20:00+01:00', contact: 'zainab.usman@example.com',
      activations: [{ id: 'act-001', deliveryMethod: 'in_person', createdBy: 'stf-principal-ikeja', createdAt: '2026-10-06T10:55:00+01:00', expiresAt: '2026-10-07T10:55:00+01:00', revealedAt: '2026-10-06T11:02:00+01:00', revealedBy: 'stf-principal-ikeja', redeemedAt: '2026-10-06T11:20:00+01:00', failedAttempts: 0, codeForDemo: 'used' }],
    },
  ];

  // Support (Scenario H): a results-entry problem, with Nurtura asking for temporary access.
  const tickets: SupportTicket[] = [
    {
      id: 'tkt-142', reference: 'NUR-2026-0142', category: 'technical', severity: 'high', title: 'Teacher cannot save JSS 2A Mathematics second CA scores',
      status: 'in_progress', createdBy: 'stf-principal-ikeja', createdAt: '2026-11-24T09:12:00+01:00',
      messages: [
        { id: 'tm1', from: 'school', authorName: 'Grace Ojo', body: 'Mr Fashola says the Save button does nothing for JSS 2A Mathematics 2nd CA. Other classes work.', at: '2026-11-24T09:12:00+01:00' },
        { id: 'tm2', from: 'nurtura', authorName: 'Nurtura Support (Ada)', body: 'Thank you. We are investigating. To check the score sheet, we need temporary read-only access to JSS 2A results for 4 hours. Please approve below if you are happy for us to look.', at: '2026-11-24T10:40:00+01:00' },
      ],
      accessRequest: { reason: 'Investigate score-saving error for JSS 2A Mathematics', scope: 'Read-only: JSS 2A results', hours: 4, status: 'pending' },
    },
    {
      id: 'tkt-131', reference: 'NUR-2026-0131', category: 'training', severity: 'normal', title: 'Training for new teachers on the attendance register',
      status: 'resolved', createdBy: 'stf-proprietor', createdAt: '2026-11-10T14:00:00+01:00',
      messages: [
        { id: 'tm3', from: 'school', authorName: 'Adaeze Okafor', body: 'Two new teachers join on Monday. Can someone walk them through the register?', at: '2026-11-10T14:00:00+01:00' },
        { id: 'tm4', from: 'nurtura', authorName: 'Nurtura Support (Tobi)', body: 'Done: we held a 30-minute session on Tuesday at 2pm. A short video guide is in the Help centre.', at: '2026-11-13T16:30:00+01:00' },
      ],
    },
  ];

  // Subscription (illustrative prices; messaging included with a fair-use allowance).
  const subscription: Subscription = {
    planName: 'Standard',
    perStudentKobo: 100 * NAIRA,
    perStaffKobo: 500 * NAIRA,
    smsUnitsPerStudent: 40,
    status: 'active',
    renewsOn: '2027-01-11',
    snapshotDate: '2026-09-28',
    invoices: [],
    usageThisTerm: { sms: 1264, whatsapp: 0, email: 388, push: 2940 },
    autoRenew: false,
    savedMethod: null,
  };
  const billedStudents = students.filter((student) => student.status === 'active').length;
  subscription.invoices.push(
    { id: 'sinv-2025-3', number: 'NURT-INV-2026-0388', term: 'Third Term 2025/2026', amountKobo: 104 * subscription.perStudentKobo + staff.length * subscription.perStaffKobo, issuedOn: '2026-05-08', status: 'paid', paidOn: '2026-05-15' },
    { id: 'sinv-2026-1', number: 'NURT-INV-2026-0911', term: 'First Term 2026/2027', amountKobo: billedStudents * subscription.perStudentKobo + staff.length * subscription.perStaffKobo, issuedOn: '2026-09-30', status: 'paid', paidOn: '2026-10-05' },
    // Second Term is invoiced early so the school can budget; it is due on the first day of term.
    { id: 'sinv-2026-2', number: 'NURT-INV-2026-1204', term: 'Second Term 2026/2027', amountKobo: billedStudents * subscription.perStudentKobo + staff.length * subscription.perStaffKobo, issuedOn: '2026-11-20', dueOn: '2027-01-11', status: 'due' },
  );

  // Staff attendance (sign-in) and leave -------------------------------------------------------------
  const leave: LeaveRequest[] = [
    { id: 'lv-001', staffId: 'stf-cg-n1b', type: 'sick', startsOn: addDays(DEMO_TODAY, -1), endsOn: addDays(DEMO_TODAY, 1), reason: 'Malaria; doctor’s note submitted to the office.', coverStaffId: 'stf-cg-n1a', status: 'approved', requestedAt: `${addDays(DEMO_TODAY, -2)}T18:30:00+01:00`, decidedBy: 'stf-principal-lekki', decidedAt: `${addDays(DEMO_TODAY, -1)}T07:10:00+01:00` },
    { id: 'lv-002', staffId: 'stf-cg-p4b', type: 'compassionate', startsOn: '2026-12-02', endsOn: '2026-12-03', reason: 'Family burial in Enugu.', status: 'pending', requestedAt: `${addDays(DEMO_TODAY, -1)}T16:05:00+01:00` },
    { id: 'lv-003', staffId: 'stf-cg-j1a', type: 'study', startsOn: '2026-12-14', endsOn: '2026-12-16', reason: 'Final examinations for my M.Ed (UNILAG). Exam marking will be done before.', status: 'pending', requestedAt: `${DEMO_TODAY}T08:15:00+01:00` },
    { id: 'lv-004', staffId: 'stf-cg-n1a', type: 'annual', startsOn: '2026-10-12', endsOn: '2026-10-13', reason: 'My sister’s wedding in Ibadan.', status: 'approved', requestedAt: '2026-10-05T12:00:00+01:00', decidedBy: 'stf-principal-lekki', decidedAt: '2026-10-06T09:00:00+01:00' },
  ];
  const onLeave = (staffId: string, date: string) => leave.some((leaveRequest) => leaveRequest.staffId === staffId && leaveRequest.status === 'approved' && date >= leaveRequest.startsOn && date <= leaveRequest.endsOn);
  const staffAttendance: StaffAttendance[] = [];
  const notYetIn = new Set(['stf-security-ikeja', 'stf-cleaner-ikeja']);
  for (const date of [...previousSchoolDays(DEMO_TODAY, 10), DEMO_TODAY]) {
    for (const staffMember of staff.filter((candidate) => candidate.role !== 'Proprietor')) {
      if (date === DEMO_TODAY && notYetIn.has(staffMember.id)) continue;
      if (onLeave(staffMember.id, date)) { staffAttendance.push({ staffId: staffMember.id, date, status: 'on_leave', recordedBy: 'stf-admin-lekki' }); continue; }
      const roll = random();
      const status = roll < 0.92 ? 'present' : roll < 0.97 ? 'late' : 'absent';
      const minute = status === 'late' ? 50 + Math.floor(random() * 40) : Math.floor(random() * 45);
      const signedInAt = `${date}T0${7 + Math.floor((minute) / 60)}:${pad(minute % 60, 2)}:00+01:00`;
      staffAttendance.push({ staffId: staffMember.id, date, status, signedInAt: status === 'absent' ? undefined : signedInAt, recordedBy: staffMember.campusId === 'cmp-lekki' ? 'stf-admin-lekki' : 'stf-principal-ikeja' });
    }
  }

  const personas: Persona[] = [
    { id: 'p-proprietor', role: 'proprietor', fullName: 'Adaeze Okafor', title: 'Proprietor, both campuses', campusId: null, staffId: 'stf-proprietor' },
    { id: 'p-principal', role: 'principal', fullName: 'Tunde Bakare', title: 'Principal, Lekki campus', campusId: 'cmp-lekki', staffId: 'stf-principal-lekki' },
    { id: 'p-head-mistress', role: 'head_mistress', fullName: 'Folake Adewale', title: 'Head mistress, Nursery and Primary, Lekki', campusId: 'cmp-lekki', staffId: 'stf-headmistress-lekki' },
    { id: 'p-assistant-head-mistress', role: 'assistant_head_mistress', fullName: 'Nneka Uche', title: 'Assistant head mistress, Lekki', campusId: 'cmp-lekki', staffId: 'stf-ahm-lekki' },
    { id: 'p-vp-academic', role: 'vice_principal_academic', fullName: 'Olumide Bankole', title: 'Vice principal (academics), Ikeja', campusId: 'cmp-ikeja', staffId: 'stf-vpacad-ikeja' },
    { id: 'p-vp-admin', role: 'vice_principal_admin', fullName: 'Halima Garba', title: 'Vice principal (admin), Ikeja', campusId: 'cmp-ikeja', staffId: 'stf-vpadmin-ikeja' },
    { id: 'p-counsellor', role: 'counsellor', fullName: 'Ngozi Okeke', title: 'School counsellor, Ikeja', campusId: 'cmp-ikeja', staffId: 'stf-counsellor-ikeja' },
    { id: 'p-teacher', role: 'teacher', fullName: 'Funmi Adeyemi', title: 'Class teacher, Nursery 1A · Phonics, Nursery 1B', campusId: 'cmp-lekki', staffId: 'stf-cg-n1a', teaches: teaching.filter((teachingAssignment) => teachingAssignment.staffId === 'stf-cg-n1a') },
    { id: 'p-primary-teacher', role: 'teacher', fullName: 'Rukayat Salami', title: 'Class teacher, Primary 1A and 2A (all subjects)', campusId: 'cmp-lekki', staffId: 'stf-cg-p1a', teaches: teaching.filter((teachingAssignment) => teachingAssignment.staffId === 'stf-cg-p1a') },
    { id: 'p-subject-teacher', role: 'teacher', fullName: 'Kunle Fashola', title: 'Class teacher, JSS 1A · Mathematics, JSS 1–3 and SSS 1A · Exam officer', duties: ['exam_officer'], campusId: 'cmp-ikeja', staffId: 'stf-cg-j1a', teaches: teaching.filter((teachingAssignment) => teachingAssignment.staffId === 'stf-cg-j1a') },
    { id: 'p-adult-student', role: 'adult_student', fullName: 'Zainab Usman', title: 'Student, SSS 3A – Science (adult account)', campusId: 'cmp-ikeja', studentId: zainab.id },
    { id: 'p-bursar', role: 'bursar', fullName: 'Ibrahim Musa', title: 'Bursar, both campuses', campusId: null, staffId: 'stf-bursar' },
    { id: 'p-parent', role: 'parent', fullName: 'Chioma Eze', title: 'Parent of Amara, Obinna and Ifeoma', campusId: null, guardianId: 'grd-chioma-eze' },
  ];

  return {
    school,
    bank: { bankName: 'Demo Bank Plc', accountName: 'BrightPath Schools Ltd', accountNumber: '0123456789' },
    personas,
    staff,
    classGroups,
    students,
    guardians,
    sessions,
    entries,
    corrections,
    assignments,
    ledger,
    evidence,
    receiptSeq,
    teaching,
    announcements,
    conversations,
    meetings,
    timetable,
    timetableRules: DEFAULT_TIMETABLE_RULES,
    lessonPlans,
    applications,
    observations,
    recognitionCategories,
    recognitions,
    portfolio,
    houses,
    rolls,
    missingAlerts,
    exeats,
    questions,
    examDevices,
    papers,
    sittings,
    attempts,
    examAudit,
    hallServers,
    nurturaSchools,
    transfers,
    passkeys,
    organisers,
    opportunities,
    nominations,
    opportunityInterests,
    warningNotes: [] as WarningNote[],
    assistantAudit: [] as AssistantAuditEntry[],
    books,
    loans,
    inventory,
    stockMovements,
    routes,
    riders,
    tripLogs,
    improvementPlans,
    regionalCells,
    scores,
    reportCards,
    accounts,
    tickets,
    subscription,
    staffAttendance,
    leave,
  };
}
