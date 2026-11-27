import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '../components/ui';
import { api, type QuestionInput, type StudentFilter } from './api';
import type { CardScan } from '../domain/idcard';
import type { AnalyticsQuestion } from '../domain/query';
import type { AnswerValue, StaffDuty, AttendanceTimes, CommunicationHours, LeaveRequest, Staff, StaffAttendanceStatus, AcademicSession, AssessmentComponent, Audience, AttendanceStatus, Conversation, DeliveryMethod, GradeBand, NewAnnouncement, NewAssignment, PaymentEvidence, ScoreRow, SupportTicket } from './types';

// `meta.background`: work the user isn't waiting on, so the app-wide activity bar ignores it.
declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: { background?: boolean };
    mutationMeta: { background?: boolean };
  }
}

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

// The demo backend pushes changes (e.g. simulated delivery reports); refresh affected views.
api.subscribe(() => void queryClient.invalidateQueries());

export const useSchool = () => useQuery({ queryKey: ['school'], queryFn: api.school });
export const useBank = () => useQuery({ queryKey: ['bank'], queryFn: api.bankDetails });
export const usePersonas = () => useQuery({ queryKey: ['personas'], queryFn: api.personas });
export const useStaff = () => useQuery({ queryKey: ['staff'], queryFn: api.staff });
export const useClassGroups = (campusId?: string | null) =>
  useQuery({ queryKey: ['classGroups', campusId ?? 'all'], queryFn: () => api.classGroups(campusId) });
export const useStudents = (studentFilter: StudentFilter) => useQuery({ queryKey: ['students', studentFilter], queryFn: () => api.students(studentFilter) });
export const useStudent = (id: string) => useQuery({ queryKey: ['student', id], queryFn: () => api.student(id) });
export const useGuardians = (studentId: string) =>
  useQuery({ queryKey: ['guardians', studentId], queryFn: () => api.guardians(studentId) });
export const useGuardian = (id: string) => useQuery({ queryKey: ['guardian', id], queryFn: () => api.guardian(id) });
export const useAttendance = (filter: { campusId?: string | null; studentId?: string; from?: string }) =>
  useQuery({ queryKey: ['attendance', filter], queryFn: () => api.attendance(filter) });
export const useSessions = (date: string) => useQuery({ queryKey: ['sessions', date], queryFn: () => api.sessions(date) });
export const useRegister = (classGroupId: string, date: string) =>
  useQuery({ queryKey: ['register', classGroupId, date], queryFn: () => api.register(classGroupId, date), enabled: !!classGroupId });
export const useAssignments = (filter: { classGroupIds?: string[]; studentIds?: string[]; campusId?: string | null }) =>
  useQuery({ queryKey: ['assignments', filter], queryFn: () => api.assignments(filter) });
export const useAssignment = (id: string) => useQuery({ queryKey: ['assignment', id], queryFn: () => api.assignment(id) });
export const useCardHolder = (scan: CardScan | null) =>
  useQuery({ queryKey: ['cardHolder', scan], queryFn: () => api.cardHolder(scan!), enabled: !!scan, retry: false });
export const useAskQuestion = () => useMutation({ mutationFn: (input: { question: AnalyticsQuestion; viewerStaffId: string; campusId: string | null }) => api.askQuestion(input.question, input.viewerStaffId, input.campusId) });
export const useLedger = (studentId: string) => useQuery({ queryKey: ['ledger', studentId], queryFn: () => api.ledger(studentId) });
export const useAllLedger = () => useQuery({ queryKey: ['ledger', 'all'], queryFn: api.allLedger });
export const useEvidence = (filter: { status?: PaymentEvidence['status']; studentId?: string }) =>
  useQuery({ queryKey: ['evidence', filter], queryFn: () => api.evidence(filter) });

/** Confirmation shown as a toast once the action succeeds; a function can word it from the arguments. */
type Success<Args, Result> = string | ((args: Args, result: Result) => string);

function useInvalidatingMutation<Args, Result>(mutationFn: (args: Args) => Promise<Result>, success?: Success<Args, Result>) {
  const providedClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (result, args) => {
      const message = typeof success === 'function' ? success(args, result) : success;
      if (message) toast(message); // an empty message means no toast (e.g. a preview)
      return providedClient.invalidateQueries();
    },
  });
}

export const useSubmitRegister = () =>
  useInvalidatingMutation((input: { classGroupId: string; date: string; marks: Record<string, AttendanceStatus>; actorId: string }) =>
    api.submitRegister(input.classGroupId, input.date, input.marks, input.actorId),
    'Register saved',
  );
export const useCorrectEntry = () =>
  useInvalidatingMutation((input: { entryId: string; next: AttendanceStatus; reason: string; actorId: string }) =>
    api.correctEntry(input.entryId, input.next, input.reason, input.actorId),
    'Attendance corrected',
  );
export const usePublishAssignment = () =>
  useInvalidatingMutation((input: { input: NewAssignment; authorId: string }) => api.publishAssignment(input.input, input.authorId), 'Assignment published');
export const useAcknowledge = () =>
  useInvalidatingMutation((input: { assignmentId: string; studentId: string; guardianId: string }) =>
    api.acknowledgeAssignment(input.assignmentId, input.studentId, input.guardianId),
    'Marked as seen',
  );
export const useRecordSubmission = () =>
  useInvalidatingMutation((input: { assignmentId: string; studentId: string; submission: 'pending' | 'submitted' | 'late' | 'excused' | 'not_submitted' }) =>
    api.recordSubmission(input.assignmentId, input.studentId, input.submission),
  );
export const useSubmitEvidence = () =>
  useInvalidatingMutation((input: Omit<PaymentEvidence, 'id' | 'status' | 'submittedAt'>) => api.submitEvidence(input), 'Payment proof sent to the school');
export const useConfirmEvidence = () =>
  useInvalidatingMutation((input: { id: string; actorId: string }) => api.confirmEvidence(input.id, input.actorId), 'Payment confirmed and receipt issued');
export const useRejectEvidence = () =>
  useInvalidatingMutation((input: { id: string; note: string; actorId: string; status: 'rejected' | 'clarification_requested' }) =>
    api.rejectEvidence(input.id, input.note, input.actorId, input.status),
    (input) => (input.status === 'rejected' ? 'Payment proof rejected' : 'Clarification requested from the parent'),
  );

// Communication (M6) -------------------------------------------------------------------------------
export const useAnnouncements = (filter: { guardianId?: string; studentId?: string; staffView?: { campusId: string | null; classGroupIds?: string[] } }) =>
  useQuery({ queryKey: ['announcements', filter], queryFn: () => api.announcements(filter) });
export const useAudienceReach = (audience: Audience) => useQuery({ queryKey: ['reach', audience], queryFn: () => api.audienceReach(audience) });
export const usePublishAnnouncement = () =>
  useInvalidatingMutation((input: { input: NewAnnouncement; authorId: string }) => api.publishAnnouncement(input.input, input.authorId), 'Announcement published');
export const useConversations = (filter: { guardianId?: string; staffId?: string; officeCampusId?: string | null }) =>
  useQuery({ queryKey: ['conversations', filter], queryFn: () => api.conversations(filter) });
export const useSendMessage = () =>
  useInvalidatingMutation((input: { conversationId: string; author: { type: 'guardian' | 'staff'; id: string }; body: string }) => api.sendMessage(input.conversationId, input.author, input.body), 'Message sent');
export const useStartConversation = () =>
  useInvalidatingMutation((input: { studentId: string; guardianId: string; to: Conversation['to']; subject: string; body: string }) => api.startConversation(input), 'Message sent');
export const useReportConversation = () => useInvalidatingMutation((id: string) => api.reportConversation(id), 'Reported to school leadership');
export const useMessageableStaff = (studentId: string) =>
  useQuery({ queryKey: ['messageableStaff', studentId], queryFn: () => api.messageableStaff(studentId), enabled: !!studentId });
export const useMarkRead = () => useInvalidatingMutation((input: { conversationId: string; reader: { type: 'guardian' | 'staff' } }) => api.markRead(input.conversationId, input.reader));
export const useAssignConversation = () => useInvalidatingMutation((input: { conversationId: string; staffId: string }) => api.assignConversation(input.conversationId, input.staffId), 'Conversation assigned');
export const useResolveConversation = () => useInvalidatingMutation((id: string) => api.resolveConversation(id), 'Marked as resolved');
export const useEscalateConversation = () =>
  useInvalidatingMutation((input: { conversationId: string; by: { type: 'guardian' | 'staff'; id: string }; reason: string }) => api.escalateConversation(input.conversationId, input.by, input.reason), 'Escalated to the head of the campus');
export const useUpdateCommunicationHours = () => useInvalidatingMutation((communicationHours: CommunicationHours) => api.updateCommunicationHours(communicationHours), 'Communication hours saved');
export const useCommunicationReport = (campusId: string | null) => useQuery({ queryKey: ['communicationReport', campusId], queryFn: () => api.communicationReport(campusId) });
export const useMeetings = (filter: { guardianId?: string; staffId?: string }) => useQuery({ queryKey: ['meetings', filter], queryFn: () => api.meetings(filter) });
export const useRequestMeeting = () => useInvalidatingMutation((input: Parameters<typeof api.requestMeeting>[0]) => api.requestMeeting(input), 'Meeting requested');
export const useRespondMeeting = () =>
  useInvalidatingMutation((input: { id: string; staffId: string; answer: Parameters<typeof api.respondMeeting>[2] }) => api.respondMeeting(input.id, input.staffId, input.answer), 'Response sent');
export const useCancelMeeting = () => useInvalidatingMutation((input: { id: string; guardianId: string }) => api.cancelMeeting(input.id, input.guardianId), 'Meeting cancelled');

// Results (M7) -------------------------------------------------------------------------------------
export const useTeaching = () => useQuery({ queryKey: ['teaching'], queryFn: api.teaching });
export const useScores = (classGroupId: string, subject: string) =>
  useQuery({ queryKey: ['scores', classGroupId, subject], queryFn: () => api.scores(classGroupId, subject), enabled: !!classGroupId && !!subject });
export const useSaveScores = () =>
  useInvalidatingMutation((input: { classGroupId: string; subject: string; rows: Array<Pick<ScoreRow, 'studentId' | 'ca1' | 'ca2' | 'exam'>>; actorId: string }) =>
    api.saveScores(input.classGroupId, input.subject, input.rows, input.actorId),
    'Scores saved',
  );
export const useResultsProgress = (campusId: string | null) => useQuery({ queryKey: ['resultsProgress', campusId], queryFn: () => api.resultsProgress(campusId) });
export const useReportCards = (studentId: string) => useQuery({ queryKey: ['reportCards', studentId], queryFn: () => api.reportCards(studentId), enabled: !!studentId });

// School settings (M3) -----------------------------------------------------------------------------
export const useUpdateClassGroup = () =>
  useInvalidatingMutation((input: { id: string; patch: { displayName?: string; classTeacherId?: string }; actorId: string }) => api.updateClassGroup(input.id, input.patch, input.actorId), 'Class updated');
export const useSetAssistantClassTeachers = () =>
  useInvalidatingMutation((input: { classGroupId: string; staffIds: string[]; actorId: string }) => api.setAssistantClassTeachers(input.classGroupId, input.staffIds, input.actorId), 'Assistant class teachers updated');
export const useUpdateAttendanceTimes = () =>
  useInvalidatingMutation((input: { list: AttendanceTimes[]; actorId: string }) => api.updateAttendanceTimes(input.list, input.actorId), 'Attendance times saved');
export const useAddClassGroup = () => useInvalidatingMutation((input: Parameters<typeof api.addClassGroup>[0]) => api.addClassGroup(input), 'Class added');
export const useSetSubjectTeacher = () =>
  useInvalidatingMutation((input: { classGroupId: string; subject: string; staffId: string }) => api.setSubjectTeacher(input.classGroupId, input.subject, input.staffId), 'Subject teacher updated');
export const useUpdateTerms = () => useInvalidatingMutation((terms: AcademicSession['terms']) => api.updateTerms(terms), 'Term dates saved');
export const useUpdateAssessment = () =>
  useInvalidatingMutation((input: { components: AssessmentComponent[]; bands: GradeBand[] }) => api.updateAssessment(input.components, input.bands), 'Assessment settings saved');

// Adult-student accounts (M9) ---------------------------------------------------------------------
export const useStudentAccounts = () => useQuery({ queryKey: ['studentAccounts'], queryFn: api.studentAccounts });
export const useEligibleStudents = (campusId: string | null) => useQuery({ queryKey: ['eligible', campusId], queryFn: () => api.eligibleStudents(campusId) });
export const useVerifyDob = () => useInvalidatingMutation((input: { studentId: string; method: string; actorId: string }) => api.verifyDob(input.studentId, input.method, input.actorId), 'Date of birth verified');
export const useActivateAccounts = () =>
  useInvalidatingMutation((input: { studentIds: string[]; deliveryMethod: DeliveryMethod; actorId: string }) => api.activateAccounts(input.studentIds, input.deliveryMethod, input.actorId), 'Activation codes issued');
export const useRevealActivation = () => useInvalidatingMutation((input: { studentId: string; actorId: string }) => api.revealActivation(input.studentId, input.actorId));
export const useSuspendAccount = () => useInvalidatingMutation((studentId: string) => api.suspendAccount(studentId), 'Account updated');
export const useRedeemActivation = () =>
  useInvalidatingMutation((input: { loginId: string; code: string; password: string; contact: string; confirm18: boolean; acceptTerms: boolean }) => api.redeemActivation(input));

// Support and subscription (M10) -------------------------------------------------------------------
export const useTickets = () => useQuery({ queryKey: ['tickets'], queryFn: api.tickets });
export const useCreateTicket = () =>
  useInvalidatingMutation((input: { input: Pick<SupportTicket, 'category' | 'severity' | 'title'> & { description: string }; author: { id: string; name: string } }) => api.createTicket(input.input, input.author), 'Support request sent');
export const useReplyTicket = () => useInvalidatingMutation((input: { ticketId: string; author: { name: string }; body: string }) => api.replyTicket(input.ticketId, input.author, input.body), 'Reply sent');
export const useDecideAccess = () => useInvalidatingMutation((input: { ticketId: string; approve: boolean; actorId: string }) => api.decideAccess(input.ticketId, input.approve, input.actorId), (input) => (input.approve ? 'Temporary access approved' : 'Access request declined'));
export const useSubscription = () => useQuery({ queryKey: ['subscription'], queryFn: api.subscription });

// Staff (P0 core) and M11 staff extended ---------------------------------------------------------------
export const useStaffMember = (id: string) => useQuery({ queryKey: ['staffMember', id], queryFn: () => api.staffMember(id), enabled: !!id });
export const useAddStaff = () =>
  useInvalidatingMutation((input: { fullName: string; role: Staff['role']; title: string; campusId: string; phone: string; email: string; startedOn: string; invite: boolean }) => api.addStaff(input), 'Staff member added');
export const useUpdateStaff = () =>
  useInvalidatingMutation((input: { id: string; patch: Partial<Pick<Staff, 'title' | 'phone' | 'email' | 'employmentStatus' | 'campusId'>> }) => api.updateStaff(input.id, input.patch), 'Staff record updated');
export const useStaffAttendance = (date: string) => useQuery({ queryKey: ['staffAttendance', date], queryFn: () => api.staffAttendance(date) });
export const useStaffAttendanceFor = (staffId: string) => useQuery({ queryKey: ['staffAttendanceFor', staffId], queryFn: () => api.staffAttendanceFor(staffId), enabled: !!staffId });
export const useMarkStaffAttendance = () =>
  useInvalidatingMutation((input: { staffId: string; date: string; status: StaffAttendanceStatus; actorId: string }) => api.markStaffAttendance(input.staffId, input.date, input.status, input.actorId), 'Staff attendance saved');
export const useLeaveRequests = (filter: { staffId?: string; campusId?: string | null }) => useQuery({ queryKey: ['leave', filter], queryFn: () => api.leaveRequests(filter) });
export const useRequestLeave = () =>
  useInvalidatingMutation((input: Pick<LeaveRequest, 'staffId' | 'type' | 'startsOn' | 'endsOn' | 'reason' | 'coverStaffId'>) => api.requestLeave(input), 'Leave request sent');
export const useDecideLeave = () => useInvalidatingMutation((input: { id: string; approve: boolean; note: string; actorId: string }) => api.decideLeave(input.id, input.approve, input.note, input.actorId), 'Leave decision recorded');
export const useCancelLeave = () => useInvalidatingMutation((id: string) => api.cancelLeave(id), 'Leave request cancelled');
export const useAssignAllSubjects = () => useInvalidatingMutation((classGroupId: string) => api.assignAllSubjectsToClassTeacher(classGroupId), 'Class teacher now takes all subjects');
export const useWorkload = (campusId: string | null) => useQuery({ queryKey: ['workload', campusId], queryFn: () => api.workload(campusId) });

// Admissions, timetable and lesson plans (M12) -----------------------------------------------------------
export const useApplications = (campusId: string | null) => useQuery({ queryKey: ['applications', campusId], queryFn: () => api.applications(campusId) });
export const useImportApplications = () =>
  useInvalidatingMutation((input: { inputs: Parameters<typeof api.importApplications>[0]; actorId: string }) => api.importApplications(input.inputs, input.actorId), (_a, result) => `${result.filter((importResult) => importResult.ok).length} application${result.filter((importResult) => importResult.ok).length === 1 ? '' : 's'} imported`);
export const useCreateApplication = () =>
  useInvalidatingMutation((input: { input: Parameters<typeof api.createApplication>[0]; actorId: string }) => api.createApplication(input.input, input.actorId), 'Application added');
export const useScheduleAssessment = () =>
  useInvalidatingMutation((input: { id: string; when: { date: string; time: string }; actorId: string }) => api.scheduleAssessment(input.id, input.when, input.actorId), 'Assessment scheduled');
export const useRecordAssessment = () => useInvalidatingMutation((input: { id: string; score: number; remark: string }) => api.recordAssessment(input.id, input.score, input.remark), 'Assessment recorded');
export const useDecideApplication = () =>
  useInvalidatingMutation((input: { id: string; decision: Parameters<typeof api.decideApplication>[1]; note: string; actorId: string }) => api.decideApplication(input.id, input.decision, input.note, input.actorId), 'Decision recorded');
export const useEnrolApplicant = () => useInvalidatingMutation((input: { id: string; classGroupId: string; actorId: string }) => api.enrolApplicant(input.id, input.classGroupId, input.actorId), 'Student enrolled');
export const useTimetable = (filter: { classGroupId?: string; staffId?: string }) =>
  useQuery({ queryKey: ['timetable', filter], queryFn: () => api.timetable(filter), enabled: !!(filter.classGroupId || filter.staffId) });
export const useSetTimetableSlot = () =>
  useInvalidatingMutation((input: { classGroupId: string; day: number; period: number; subject: string | null; actorId: string }) => api.setTimetableSlot(input.classGroupId, input.day, input.period, input.subject, input.actorId), 'Timetable updated');
export const useTimetableRules = () => useQuery({ queryKey: ['timetableRules'], queryFn: api.timetableRules });
/** Preview (apply: false) or apply a generated timetable. */
export const useGenerateTimetable = () =>
  useInvalidatingMutation((input: { campusId: string; rules: Parameters<typeof api.generateTimetable>[1]; actorId: string; apply: boolean }) => api.generateTimetable(input.campusId, input.rules, input.actorId, input.apply), (input) => (input.apply ? 'New timetable applied' : ''));
export const useLessonPlans = (filter: { staffId?: string; campusId?: string | null; weekStarting?: string }) => useQuery({ queryKey: ['lessonPlans', filter], queryFn: () => api.lessonPlans(filter) });
export const useSaveLessonPlan = () => useInvalidatingMutation((input: { input: Parameters<typeof api.saveLessonPlan>[0]; submit: boolean }) => api.saveLessonPlan(input.input, input.submit), (input) => (input.submit ? 'Lesson plan submitted for review' : 'Draft saved'));
export const useReviewLessonPlan = () =>
  useInvalidatingMutation((input: { id: string; approve: boolean; note: string; reviewerId: string }) => api.reviewLessonPlan(input.id, input.approve, input.note, input.reviewerId), (input) => (input.approve ? 'Lesson plan approved' : 'Lesson plan returned for changes'));
export const useGuardianNameByPhone = (phone: string) => useQuery({ queryKey: ['guardianByPhone', phone], queryFn: () => api.guardianNameByPhone(phone), enabled: !!phone });

// Student development (M13) ---------------------------------------------------------------------------
export const useObservations = (filter: { studentId?: string; classGroupId?: string; guardianId?: string }) =>
  useQuery({ queryKey: ['observations', filter], queryFn: () => api.observations(filter), enabled: !!(filter.studentId || filter.classGroupId || filter.guardianId) });
export const useAddObservation = () => useInvalidatingMutation((input: { input: Parameters<typeof api.addObservation>[0]; authorId: string }) => api.addObservation(input.input, input.authorId), 'Observation saved');
export const useReviseObservation = () => useInvalidatingMutation((input: { id: string; patch: Parameters<typeof api.reviseObservation>[1]; by: string }) => api.reviseObservation(input.id, input.patch, input.by), 'Observation updated');
export const useDeleteObservation = () => useInvalidatingMutation((input: { id: string; by: string }) => api.deleteObservation(input.id, input.by), 'Observation deleted');
export const useWithdrawObservation = () => useInvalidatingMutation((input: { id: string; by: string; reason: string }) => api.withdrawObservation(input.id, input.by, input.reason), 'Observation withdrawn');
export const useRecognitionCategories = () => useQuery({ queryKey: ['recognitionCategories'], queryFn: api.recognitionCategories });
export const useRecognitions = (filter: { campusId?: string | null; guardianId?: string; studentId?: string }) => useQuery({ queryKey: ['recognitions', filter], queryFn: () => api.recognitions(filter) });
export const useCheckEligibility = () => useInvalidatingMutation((input: { categoryId: string; campusId: string | null; by: string }) => api.checkEligibility(input.categoryId, input.campusId, input.by));
export const useNominate = () => useInvalidatingMutation((input: { studentId: string; categoryId: string; reason: string; by: string }) => api.nominate(input.studentId, input.categoryId, input.reason, input.by), 'Nomination recorded');
export const useDecideRecognition = () => useInvalidatingMutation((input: { id: string; award: boolean; note: string; by: string }) => api.decideRecognition(input.id, input.award, input.note, input.by), 'Recognition decision recorded');
export const usePortfolio = (filter: { studentId?: string; guardianId?: string }) => useQuery({ queryKey: ['portfolio', filter], queryFn: () => api.portfolio(filter), enabled: !!(filter.studentId || filter.guardianId) });
export const useAddPortfolioItem = () => useInvalidatingMutation((input: { input: Parameters<typeof api.addPortfolioItem>[0]; by: string }) => api.addPortfolioItem(input.input, input.by), 'Added to portfolio');
export const useRequestPortfolioConsent = () => useInvalidatingMutation((id: string) => api.requestPortfolioConsent(id), 'Consent requested from the parent');
export const useRespondPortfolioConsent = () =>
  useInvalidatingMutation((input: { id: string; by: { guardianId?: string; studentId?: string }; grant: boolean }) => api.respondPortfolioConsent(input.id, input.by, input.grant), 'Response recorded');

// Boarding (M14) ----------------------------------------------------------------------------------------
export const useHouses = (campusId: string | null) => useQuery({ queryKey: ['houses', campusId], queryFn: () => api.houses(campusId) });
export const useRolls = (houseId: string) => useQuery({ queryKey: ['rolls', houseId], queryFn: () => api.rolls(houseId), enabled: !!houseId });
export const useSubmitRoll = () =>
  useInvalidatingMutation((input: { houseId: string; date: string; slot: 'morning' | 'night'; entries: Parameters<typeof api.submitRoll>[3]; takenBy: string }) => api.submitRoll(input.houseId, input.date, input.slot, input.entries, input.takenBy), 'Roll call saved');
export const useMissingAlerts = (campusId: string | null) => useQuery({ queryKey: ['missingAlerts', campusId], queryFn: () => api.missingAlerts(campusId) });
export const useResolveAlert = () => useInvalidatingMutation((input: { id: string; note: string; by: string }) => api.resolveAlert(input.id, input.note, input.by), 'Alert resolved');
export const useExeats = (filter: { campusId?: string | null; guardianId?: string }) => useQuery({ queryKey: ['exeats', filter], queryFn: () => api.exeats(filter) });
export const useBoardersOf = (guardianId: string) => useQuery({ queryKey: ['boardersOf', guardianId], queryFn: () => api.boardersOf(guardianId), enabled: !!guardianId });
export const useRequestExeat = () => useInvalidatingMutation((input: Parameters<typeof api.requestExeat>[0]) => api.requestExeat(input), 'Exeat requested');
export const useDecideExeat = () => useInvalidatingMutation((input: { id: string; approve: boolean; note: string; by: string }) => api.decideExeat(input.id, input.approve, input.note, input.by), 'Exeat decision recorded');
export const useCheckOutExeat = () => useInvalidatingMutation((input: { id: string; collectorMatches: boolean; by: string }) => api.checkOutExeat(input.id, input.collectorMatches, input.by), 'Checked out');
export const useCheckInExeat = () => useInvalidatingMutation((id: string) => api.checkInExeat(id), 'Checked back in');
export const useCancelExeat = () => useInvalidatingMutation((input: { id: string; guardianId: string }) => api.cancelExeat(input.id, input.guardianId), 'Exeat cancelled');

// CBT and ExamPrep (M15) ---------------------------------------------------------------------------------
export const useSittings = (campusId: string | null) => useQuery({ queryKey: ['sittings', campusId], queryFn: () => api.sittings(campusId), refetchInterval: 5000 });
export const useSittingConsole = (id: string, actorId: string) => useQuery({ queryKey: ['sittingConsole', id, actorId], queryFn: () => api.sittingConsole(id, actorId), refetchInterval: 2000, retry: false });
export const useExamClock = () => useQuery({ queryKey: ['examClock'], queryFn: api.examClock });
export const useExamDevices = (campusId: string | null) => useQuery({ queryKey: ['examDevices', campusId], queryFn: () => api.examDevices(campusId) });
export const useRegisterDevice = () => useInvalidatingMutation((input: { label: string; campusId: string; actorId: string }) => api.registerDevice(input.label, input.campusId, input.actorId), 'Desk registered');
export const useAdvanceExamClock = () => useInvalidatingMutation((minutes: number) => api.advanceExamClock(minutes));
export const useExtendAttempt = () => useInvalidatingMutation((input: { attemptId: string; minutes: number; reason: string; by: string }) => api.extendAttempt(input.attemptId, input.minutes, input.reason, input.by), 'Extra time given');
export const useVoidAttempt = () => useInvalidatingMutation((input: { attemptId: string; reason: string; by: string }) => api.voidAttempt(input.attemptId, input.reason, input.by), 'Attempt voided');
export const useCloseSitting = () => useInvalidatingMutation((input: { sittingId: string; by: string }) => api.closeSitting(input.sittingId, input.by), 'Sitting closed');

// Papers and scheduling
export const usePapers = (actorId: string) => useQuery({ queryKey: ['papers', actorId], queryFn: () => api.papers(actorId) });
export const useSavePaper = () => useInvalidatingMutation((input: { paper: Parameters<typeof api.savePaper>[0]; actorId: string }) => api.savePaper(input.paper, input.actorId), 'Paper saved');
export const useSubmitPaper = () => useInvalidatingMutation((input: { id: string; actorId: string }) => api.submitPaper(input.id, input.actorId), 'Sent for approval');
export const useApprovePaper = () => useInvalidatingMutation((input: { id: string; actorId: string }) => api.approvePaper(input.id, input.actorId), 'Paper approved and locked');
export const useReturnPaper = () => useInvalidatingMutation((input: { id: string; note: string; actorId: string }) => api.returnPaper(input.id, input.note, input.actorId), 'Returned to the author');
export const useScheduleSitting = () => useInvalidatingMutation((input: { sitting: Parameters<typeof api.scheduleSitting>[0]; actorId: string }) => api.scheduleSitting(input.sitting, input.actorId), 'Exam scheduled');
export const useCancelSitting = () => useInvalidatingMutation((input: { sittingId: string; actorId: string }) => api.cancelSitting(input.sittingId, input.actorId), 'Sitting cancelled');

// The candidate's desk. Answer saves are quiet for the app-wide activity bar: the desk shows "Saving…" itself.
export const useDesk = (token: string) => useQuery({ queryKey: ['desk', token], queryFn: () => api.desk(token), refetchInterval: 1000, retry: false, enabled: !!token });
export const useDeskSignIn = () => useMutation({ mutationFn: (input: { token: string; password: string; fullName: string }) => api.deskSignIn(input.token, input.password, input.fullName) });
export const useDeskStart = () => useInvalidatingMutation((input: { token: string; password: string; studentId: string }) => api.deskStart(input.token, input.password, input.studentId));
export const useSaveAnswer = () => useMutation({ mutationFn: (input: { token: string; questionId: string; answer: AnswerValue }) => api.saveAnswer(input.token, input.questionId, input.answer), meta: { background: true } });
export const useSubmitAttempt = () => useInvalidatingMutation((input: { token: string }) => api.submitAttempt(input.token));

// Marking and results
export const useMarkingSheet = (sittingId: string, actorId: string, enabled: boolean) => useQuery({ queryKey: ['markingSheet', sittingId, actorId], queryFn: () => api.markingSheet(sittingId, actorId), enabled, retry: false });
export const useAwardMark = () => useInvalidatingMutation((input: { attemptId: string; questionId: string; marks: number; actorId: string }) => api.awardMark(input.attemptId, input.questionId, input.marks, input.actorId), '');
export const useSittingResults = (id: string, enabled: boolean) => useQuery({ queryKey: ['sittingResults', id], queryFn: () => api.sittingResults(id), enabled, retry: false });
export const useReleaseResults = () => useInvalidatingMutation((input: { sittingId: string; by: string }) => api.releaseResults(input.sittingId, input.by), 'Results released; parents have been told');
export const useSendSittingToResults = () => useInvalidatingMutation((input: { sittingId: string; actorId: string }) => api.sendSittingToResults(input.sittingId, input.actorId), (_input, count) => `${count} score${count === 1 ? '' : 's'} sent to results`);
export const useParentExamResults = (guardianId: string) => useQuery({ queryKey: ['parentExamResults', guardianId], queryFn: () => api.parentExamResults(guardianId), enabled: !!guardianId });
export const useStudentExamResults = (studentId: string) => useQuery({ queryKey: ['studentExamResults', studentId], queryFn: () => api.studentExamResults(studentId), enabled: !!studentId });

// Question bank
export const useQuestionBank = (actorId: string, subject?: string) => useQuery({ queryKey: ['questionBank', actorId, subject], queryFn: () => api.questionBank(actorId, subject) });
export const useAddQuestion = () => useInvalidatingMutation((input: { input: QuestionInput; authorId: string }) => api.addQuestion(input.input, input.authorId), 'Question added');
export const useUpdateQuestion = () => useInvalidatingMutation((input: { id: string; input: QuestionInput; actorId: string }) => api.updateQuestion(input.id, input.input, input.actorId), 'Question updated');
export const useSetStaffDuty = () => useInvalidatingMutation((input: { staffId: string; duty: StaffDuty; on: boolean; actorId: string }) => api.setStaffDuty(input.staffId, input.duty, input.on, input.actorId), (input) => (input.on ? 'Duty granted' : 'Duty removed'));

// Subscription automation, transfers and passkeys (M16) -----------------------------------------------------
export const usePaySubscriptionInvoice = () =>
  useInvalidatingMutation((input: { invoiceId: string; method: 'card' | 'transfer'; saveCard: boolean; actorId: string }) => api.paySubscriptionInvoice(input.invoiceId, input.method, input.saveCard, input.actorId), 'Payment recorded');
export const useSetAutoRenew = () => useInvalidatingMutation((on: boolean) => api.setAutoRenew(on), 'Auto-renew updated');
export const useNurturaSchools = (searchText: string) => useQuery({ queryKey: ['nurturaSchools', searchText], queryFn: () => api.nurturaSchools(searchText) });
export const useTransfers = (filter: { guardianId?: string; campusId?: string | null }) => useQuery({ queryKey: ['transfers', filter], queryFn: () => api.transfers(filter) });
export const useRequestTransfer = () =>
  useInvalidatingMutation((input: { studentId: string; schoolCode: string; include: Parameters<typeof api.requestTransfer>[2]; actorId: string }) => api.requestTransfer(input.studentId, input.schoolCode, input.include, input.actorId), 'Transfer requested');
export const useRespondTransferConsent = () => useInvalidatingMutation((input: { id: string; guardianId: string; grant: boolean }) => api.respondTransferConsent(input.id, input.guardianId, input.grant), 'Response recorded');
export const useTransferPackage = (id: string) => useQuery({ queryKey: ['transferPackage', id], queryFn: () => api.transferPackage(id), enabled: !!id });
export const useSendTransfer = () => useInvalidatingMutation((input: { id: string; actorId: string }) => api.sendTransfer(input.id, input.actorId), 'Records sent to the new school');
export const useCancelTransfer = () => useInvalidatingMutation((id: string) => api.cancelTransfer(id), 'Transfer cancelled');
export const useAcceptIncomingTransfer = () => useInvalidatingMutation((input: { id: string; campusId: string; actorId: string }) => api.acceptIncomingTransfer(input.id, input.campusId, input.actorId), 'Transfer accepted');
export const usePasskeys = (staffId: string) => useQuery({ queryKey: ['passkeys', staffId], queryFn: () => api.passkeys(staffId), enabled: !!staffId });
export const useAddPasskey = () => useInvalidatingMutation((input: { staffId: string; label: string }) => api.addPasskey(input.staffId, input.label), 'Passkey added');
export const useRemovePasskey = () => useInvalidatingMutation((input: { id: string; staffId: string }) => api.removePasskey(input.id, input.staffId), 'Passkey removed');

// Opportunity Network (M17) --------------------------------------------------------------------------------
export const useOpportunities = (campusId: string | null) => useQuery({ queryKey: ['opportunities', campusId], queryFn: () => api.opportunities(campusId) });
export const useOpportunitiesForStudent = (studentId: string) => useQuery({ queryKey: ['oppsForStudent', studentId], queryFn: () => api.opportunitiesForStudent(studentId), enabled: !!studentId });
export const useEligibleFor = (opportunityId: string, campusId: string | null) => useQuery({ queryKey: ['eligibleFor', opportunityId, campusId], queryFn: () => api.eligibleFor(opportunityId, campusId), enabled: !!opportunityId });
export const useNominations = (filter: { opportunityId?: string; guardianId?: string; studentId?: string }) => useQuery({ queryKey: ['nominations', filter], queryFn: () => api.nominations(filter), enabled: !!(filter.opportunityId || filter.guardianId || filter.studentId) });
export const useNominateForOpportunity = () => useInvalidatingMutation((input: { opportunityId: string; studentId: string; reason: string; by: string }) => api.nominateForOpportunity(input.opportunityId, input.studentId, input.reason, input.by), 'Suggestion sent to the principal or head mistress');
export const useRespondNominationConsent = () => useInvalidatingMutation((input: { id: string; guardianId: string; grant: boolean }) => api.respondNominationConsent(input.id, input.guardianId, input.grant), 'Response sent to the school');
export const useSubmitNomination = () => useInvalidatingMutation((input: { id: string; by: string }) => api.submitNomination(input.id, input.by), 'Marked as registered with the organiser');
export const useMarkInterest = () => useInvalidatingMutation((input: { opportunityId: string; campusId: string; by: string }) => api.markInterest(input.opportunityId, input.campusId, input.by), 'Interest recorded. The principal or head mistress can now share it with teachers.');
export const useWithdrawInterest = () => useInvalidatingMutation((input: { id: string; by: string }) => api.withdrawInterest(input.id, input.by), 'Interest withdrawn');
export const useShareInterest = () => useInvalidatingMutation((input: { id: string; staffIds: string[]; brief: string; by: string }) => api.shareInterest(input.id, input.staffIds, input.brief, input.by), 'Shared with the teachers');
export const useAddInterestNote = () => useInvalidatingMutation((input: { id: string; text: string; by: string }) => api.addInterestNote(input.id, input.text, input.by), 'Message posted');
export const useDecideSuggestion = () => useInvalidatingMutation((input: { id: string; approve: boolean; note: string; by: string }) => api.decideSuggestion(input.id, input.approve, input.note, input.by), (input) => (input.approve ? 'Approved. The parent has been asked.' : 'Suggestion not taken forward'));
export const useWithdrawNomination = () => useInvalidatingMutation((id: string) => api.withdrawNomination(id), 'Nomination withdrawn');
export const useRecordOutcome = () =>
  useInvalidatingMutation((input: { id: string; result: Parameters<typeof api.recordOutcome>[1]; note: string; addToPortfolio: boolean; by: string }) => api.recordOutcome(input.id, input.result, input.note, input.addToPortfolio, input.by), 'Outcome recorded');
export const useReportOpportunity = () => useInvalidatingMutation((input: { id: string; reason: string; by: string }) => api.reportOpportunity(input.id, input.reason, input.by), 'Report sent to Nurtura moderators');

// Analytics and early warning (M18) ------------------------------------------------------------------------
export const useAnalytics = (filter: { campusId: string | null; classGroupIds?: string[]; includeFinance: boolean }) => useQuery({ queryKey: ['analytics', filter], queryFn: () => api.analytics(filter) });
export const useAcknowledgeWarning = () => useInvalidatingMutation((input: { studentId: string; note: string; by: string }) => api.acknowledgeWarning(input.studentId, input.note, input.by));

// School assistant (M19) -------------------------------------------------------------------------------------
export const useAskAssistant = () => useInvalidatingMutation((input: { persona: Parameters<typeof api.askAssistant>[0]; question: string }) => api.askAssistant(input.persona, input.question));
export const useConfirmAssistantAction = () => useInvalidatingMutation((input: { actionId: string; personaId: string; confirm: boolean }) => api.confirmAssistantAction(input.actionId, input.personaId, input.confirm), 'Done');
export const useAssistantAudit = () => useQuery({ queryKey: ['assistantAudit'], queryFn: api.assistantAudit });

// Library and inventory (M20) --------------------------------------------------------------------------------
export const useLibrary = (campusId: string | null) => useQuery({ queryKey: ['library', campusId], queryFn: () => api.library(campusId) });
export const useLoans = (campusId: string | null) => useQuery({ queryKey: ['loans', campusId], queryFn: () => api.loans(campusId) });
export const useIssueBook = () => useInvalidatingMutation((input: { bookId: string; borrower: { kind: 'student' | 'staff'; id: string }; by: string }) => api.issueBook(input.bookId, input.borrower, input.by), 'Book issued');
export const useReturnBook = () => useInvalidatingMutation((id: string) => api.returnBook(id), 'Book returned');
export const useAddBook = () => useInvalidatingMutation((input: Parameters<typeof api.addBook>[0]) => api.addBook(input), 'Book added');
export const useInventory = (campusId: string | null) => useQuery({ queryKey: ['inventory', campusId], queryFn: () => api.inventory(campusId) });
export const useStockMovements = (itemId: string) => useQuery({ queryKey: ['stockMovements', itemId], queryFn: () => api.stockMovements(itemId), enabled: !!itemId });
export const useMoveStock = () => useInvalidatingMutation((input: { itemId: string; kind: 'in' | 'out'; quantity: number; note: string; by: string }) => api.moveStock(input.itemId, input.kind, input.quantity, input.note, input.by), 'Stock updated');

// Transport (M21) -----------------------------------------------------------------------------------------------
export const useTransport = (campusId: string | null) => useQuery({ queryKey: ['transport', campusId], queryFn: () => api.transport(campusId) });
export const useAssignRider = () => useInvalidatingMutation((input: { studentId: string; routeId: string; stop: string }) => api.assignRider(input.studentId, input.routeId, input.stop), 'Rider assigned');
export const useRemoveRider = () => useInvalidatingMutation((studentId: string) => api.removeRider(studentId), 'Rider removed');
export const useRecordTrip = () =>
  useInvalidatingMutation((input: { routeId: string; leg: 'morning' | 'afternoon'; entries: { studentId: string; status: 'boarded' | 'not_boarded' | 'dropped_off' }[]; by: string }) => api.recordTrip(input.routeId, input.leg, input.entries, input.by), 'Trip recorded');
export const useChildTransport = (guardianId: string) => useQuery({ queryKey: ['childTransport', guardianId], queryFn: () => api.childTransport(guardianId), enabled: !!guardianId });

// Cross-campus operations (M22) ---------------------------------------------------------------------------------
export const useCampusOverview = () => useQuery({ queryKey: ['campusOverview'], queryFn: api.campusOverview });
export const useMoveStudentCampus = () => useInvalidatingMutation((input: { studentId: string; classGroupId: string; reason: string; by: string }) => api.moveStudentCampus(input.studentId, input.classGroupId, input.reason, input.by), 'Student moved to the new campus');
export const useCampusMoves = () => useQuery({ queryKey: ['campusMoves'], queryFn: api.campusMoves });
export const useSetStaffCampuses = () => useInvalidatingMutation((input: { staffId: string; alsoAt: string[] }) => api.setStaffCampuses(input.staffId, input.alsoAt), 'Campuses updated');

// Local-network CBT (M23) -----------------------------------------------------------------------------------------
export const useHallServers = (campusId: string | null) => useQuery({ queryKey: ['hallServers', campusId], queryFn: () => api.hallServers(campusId) });
export const useSyncHallClock = () => useInvalidatingMutation((id: string) => api.syncHallClock(id));
export const useSetHallInternet = () => useInvalidatingMutation((input: { id: string; online: boolean }) => api.setHallInternet(input.id, input.online));
export const useSyncHallServer = () => useInvalidatingMutation((id: string) => api.syncHallServer(id));
export const useSetSittingMode = () => useInvalidatingMutation((input: { sittingId: string; mode: 'cloud' | 'local'; by: string }) => api.setSittingMode(input.sittingId, input.mode, input.by));

// Accounting, bank matching, improvement plans and regional cells (M24) ---------------------------------------------
export const useAccountingJournal = (from: string, to: string) => useQuery({ queryKey: ['journal', from, to], queryFn: () => api.accountingJournal(from, to) });
export const useMatchBankStatement = () => useMutation({ mutationFn: (text: string) => api.matchBankStatement(text) });
export const useSampleStatement = () => useMutation({ mutationFn: () => api.sampleStatement() });
export const useImprovementPlans = () => useQuery({ queryKey: ['improvementPlans'], queryFn: api.improvementPlans });
export const useToggleAction = () => useInvalidatingMutation((input: { planId: string; goalId: string; actionId: string }) => api.toggleAction(input.planId, input.goalId, input.actionId), 'Plan updated');
export const useAddPlanAction = () => useInvalidatingMutation((input: { planId: string; goalId: string; input: { text: string; owner: string; due: string } }) => api.addPlanAction(input.planId, input.goalId, input.input), 'Action added');
export const useRegionalCell = () => useQuery({ queryKey: ['regionalCell'], queryFn: api.regionalCell });
export const useSetCellOptIn = () => useInvalidatingMutation((input: { on: boolean; by: string }) => api.setCellOptIn(input.on, input.by), 'Benchmark sharing updated');
