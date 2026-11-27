import { createRootRoute, createRoute, createRouter, Navigate, Outlet } from '@tanstack/react-router';
import { AppShell } from './components/AppShell';
import { homeFor } from './domain/access';
import { AssignmentDetailPage, AssignmentsPage, NewAssignmentPage } from './pages/Assignments';
import { ActivatePage } from './pages/Activate';
import { AnnouncementsPage } from './pages/Announcements';
import { AttendancePage } from './pages/Attendance';
import { CalendarPage } from './pages/Calendar';
import { ChildrenPage } from './pages/Children';
import { ClassDetailPage, ClassesPage } from './pages/Classes';
import { LeavePage } from './pages/Leave';
import { AdmissionsPage } from './pages/Admissions';
import { TimetablePage } from './pages/Timetable';
import { LessonPlansPage } from './pages/LessonPlans';
import { DevelopmentPage } from './pages/Development';
import { BoardingPage } from './pages/Boarding';
import { ExamsPage, SittingConsolePage } from './pages/Exams';
import { CbtScreen } from './pages/CbtScreen';
import { AccountPage, TransfersPage } from './pages/Transfers';
import { OpportunitiesPage } from './pages/Opportunities';
import { AnalyticsPage } from './pages/Analytics';
import { AssistantPage } from './pages/Assistant';
import { LibraryPage } from './pages/Library';
import { TransportPage } from './pages/Transport';
import { CampusesPage } from './pages/Campuses';
import { AccountingPage, ImprovementPage } from './pages/Accounting';
import { StaffPage, StaffProfilePage } from './pages/Staff';
import { FeesPage } from './pages/Fees';
import { MessagesPage } from './pages/Messages';
import { MyClassPage } from './pages/MyClass';
import { OverviewPage } from './pages/Overview';
import { PlannedPage } from './pages/Planned';
import { ResultsPage } from './pages/Results';
import { SettingsPage } from './pages/Settings';
import { SignInPage } from './pages/SignIn';
import { StudentAccountsPage } from './pages/StudentAccounts';
import { StudentHomePage } from './pages/StudentHome';
import { SubscriptionPage } from './pages/Subscription';
import { SupportPage } from './pages/Support';
import { GuidePage } from './pages/Guide';
import { StudentProfilePage, StudentsPage } from './pages/Students';
import { useSession } from './session';

function Home() {
  const { persona } = useSession();
  return <Navigate to={persona ? homeFor(persona.role) : '/sign-in'} />;
}

const root = createRootRoute({ component: Outlet, notFoundComponent: () => <Navigate to="/" /> });
const index = createRoute({ getParentRoute: () => root, path: '/', component: Home });
const signIn = createRoute({ getParentRoute: () => root, path: '/sign-in', component: SignInPage });
const activate = createRoute({ getParentRoute: () => root, path: '/activate', component: ActivatePage });
const app = createRoute({ getParentRoute: () => root, id: 'app', component: AppShell });
const overview = createRoute({ getParentRoute: () => app, path: '/overview', component: OverviewPage });
const myClass = createRoute({ getParentRoute: () => app, path: '/my-class', component: MyClassPage });
const children = createRoute({ getParentRoute: () => app, path: '/children', component: ChildrenPage });
const students = createRoute({ getParentRoute: () => app, path: '/students', component: StudentsPage });
const student = createRoute({ getParentRoute: () => app, path: '/students/$studentId', component: StudentProfilePage });
const attendance = createRoute({ getParentRoute: () => app, path: '/attendance', component: AttendancePage });
const assignments = createRoute({ getParentRoute: () => app, path: '/assignments', component: AssignmentsPage });
const newAssignment = createRoute({ getParentRoute: () => app, path: '/assignments/new', component: NewAssignmentPage });
const assignment = createRoute({ getParentRoute: () => app, path: '/assignments/$assignmentId', component: AssignmentDetailPage });
const fees = createRoute({ getParentRoute: () => app, path: '/fees', component: FeesPage });
const calendar = createRoute({ getParentRoute: () => app, path: '/calendar', component: CalendarPage });
const results = createRoute({ getParentRoute: () => app, path: '/results', component: ResultsPage });
const announcements = createRoute({ getParentRoute: () => app, path: '/announcements', component: AnnouncementsPage });
const messages = createRoute({ getParentRoute: () => app, path: '/messages', component: MessagesPage });
const settings = createRoute({ getParentRoute: () => app, path: '/settings', component: SettingsPage });
const studentAccounts = createRoute({ getParentRoute: () => app, path: '/student-accounts', component: StudentAccountsPage });
const me = createRoute({ getParentRoute: () => app, path: '/me', component: StudentHomePage });
const support = createRoute({ getParentRoute: () => app, path: '/support', component: SupportPage });
const subscription = createRoute({ getParentRoute: () => app, path: '/subscription', component: SubscriptionPage });
const classesRoute = createRoute({ getParentRoute: () => app, path: '/classes', component: ClassesPage });
const classDetail = createRoute({ getParentRoute: () => app, path: '/classes/$classId', component: ClassDetailPage });
const staffRoute = createRoute({ getParentRoute: () => app, path: '/staff', component: StaffPage });
const staffProfile = createRoute({ getParentRoute: () => app, path: '/staff/$staffId', component: StaffProfilePage });
const leaveRoute = createRoute({ getParentRoute: () => app, path: '/leave', component: LeavePage });
const admissions = createRoute({ getParentRoute: () => app, path: '/admissions', component: AdmissionsPage });
const timetable = createRoute({ getParentRoute: () => app, path: '/timetable', component: TimetablePage });
const lessonPlans = createRoute({ getParentRoute: () => app, path: '/lesson-plans', component: LessonPlansPage });
const development = createRoute({ getParentRoute: () => app, path: '/development', component: DevelopmentPage });
const boarding = createRoute({ getParentRoute: () => app, path: '/boarding', component: BoardingPage });
const exams = createRoute({ getParentRoute: () => app, path: '/exams', component: ExamsPage });
const sittingConsole = createRoute({ getParentRoute: () => app, path: '/exams/$sittingId', component: SittingConsolePage });
// The candidate kiosk screen sits outside the app shell: no navigation, no account.
// The candidate's desk: a registered device opens /cbt?device=<its token>. No login; the exam password and the candidate's name start an attempt.
const cbt = createRoute({ getParentRoute: () => root, path: '/cbt', component: CbtScreen, validateSearch: (search: Record<string, unknown>) => ({ device: String(search.device ?? '') }) });
const transfers = createRoute({
  getParentRoute: () => app,
  path: '/transfers',
  component: TransfersPage,
  // ?studentId= opens a new transfer for that student (from the student's profile).
  validateSearch: (search: Record<string, unknown>): { studentId?: string } => (typeof search.studentId === 'string' && search.studentId ? { studentId: search.studentId } : {}),
});
const account = createRoute({ getParentRoute: () => app, path: '/account', component: AccountPage });
const opportunities = createRoute({ getParentRoute: () => app, path: '/opportunities', component: OpportunitiesPage });
const analytics = createRoute({ getParentRoute: () => app, path: '/analytics', component: AnalyticsPage });
const assistant = createRoute({ getParentRoute: () => app, path: '/assistant', component: AssistantPage });
const library = createRoute({ getParentRoute: () => app, path: '/library', component: LibraryPage });
const transport = createRoute({ getParentRoute: () => app, path: '/transport', component: TransportPage });
const campuses = createRoute({ getParentRoute: () => app, path: '/campuses', component: CampusesPage });
const accounting = createRoute({ getParentRoute: () => app, path: '/accounting', component: AccountingPage });
const improvement = createRoute({ getParentRoute: () => app, path: '/improvement', component: ImprovementPage });
const guide = createRoute({ getParentRoute: () => app, path: '/guide', component: GuidePage });
const planned = createRoute({ getParentRoute: () => app, path: '/planned/$key', component: PlannedPage });

const routeTree = root.addChildren([
  index,
  signIn,
  activate,
  cbt,
  app.addChildren([overview, myClass, children, students, student, attendance, assignments, newAssignment, assignment, fees, calendar, results, announcements, messages, settings, studentAccounts, me, support, subscription, classesRoute, classDetail, staffRoute, staffProfile, leaveRoute, admissions, timetable, lessonPlans, development, boarding, exams, sittingConsole, transfers, account, opportunities, analytics, assistant, library, transport, campuses, accounting, improvement, guide, planned]),
]);

export const router = createRouter({ routeTree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
