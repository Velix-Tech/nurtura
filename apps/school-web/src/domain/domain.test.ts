import { describe, expect, it } from 'vitest';
import { DemoApi } from '../data/api';
import { createDemoState } from '../data/seed';
import type { Assignment, LedgerEntry, Question } from '../data/types';
import { summarise, validateCorrection } from './attendance';
import { formClassIds, subjectsTaught, teacherClassIds } from './access';
import { reachOf } from './audience';
import { LEVEL_LADDER, sectionOfLevel, subjectsFor } from './curriculum';
import { DEFAULT_COMMUNICATION_HOURS, nextOpening, validateHours, withinHours } from './communication';
import { clashFor, combinedClasses, teacherFor, WEEKLY_PERIODS, weeklyPeriods } from './timetable';
import { canMove, normalisePhone, typicalAge } from './admissions';
import { checkRule, labelWarnings } from './development';
import { defaultRoll, isOverdue } from './boarding';
import { acceptsAnswer, answerFits, autoMarks, awaitingMarking, blankCount, deadlineFor, localReadiness, matchCandidates, maxMarks, samePassword, scoreOf, shuffled } from './cbt';
import { parseRichText, plainText } from './richText';
import { ALWAYS_AVAILABLE, remindersUpTo, stageOn } from './subscription';
import { eligibility, reaches } from './opportunities';
import { indicatorsFor, levelOf } from './analytics';
import { DAILY_BUDGET, findClassIn, parseQuestion } from './assistant';
import { parseStatement, toCsv } from './accounting';
import { classLabel, countSchoolDays, isSchoolDay, nextLevel, nextSessionName, positionIn, promotionFor, termLabel } from './calendar';
import { DEFAULT_ASSESSMENT, gradeFor, parseScore, totalOf } from './grading';
import { ageOn, DEMO_TODAY, previousSchoolDays } from './dates';
import { parentMessage, reachSummary, smsSegments } from './delivery';
import { balanceOf, feeState, statement } from './money';

const entry = (amountKobo: number, kind: LedgerEntry['kind'] = amountKobo > 0 ? 'invoice' : 'payment', date = '2026-09-14'): LedgerEntry => ({
  id: `l${Math.random()}`, studentId: 's', date, kind, description: '', amountKobo,
});

describe('money', () => {
  it('derives balances and fee state from ledger lines only', () => {
    const lines = [entry(40_000_00), entry(5_000_00), entry(-20_000_00, 'payment', '2026-09-20')];
    expect(balanceOf(lines)).toBe(25_000_00);
    expect(feeState(lines)).toBe('part_paid');
    expect(feeState([entry(10_00), entry(-10_00)])).toBe('paid');
    expect(feeState([entry(10_00)])).toBe('unpaid');
    expect(feeState([entry(10_00), entry(-15_00)])).toBe('in_credit');
  });

  it('statement running balance ends at the balance', () => {
    const lines = [entry(-100, 'payment', '2026-10-01'), entry(500, 'invoice', '2026-09-01')];
    const statementLines = statement(lines);
    expect(statementLines[0]!.date).toBe('2026-09-01');
    expect(statementLines.at(-1)!.runningKobo).toBe(balanceOf(lines));
  });
});

describe('attendance', () => {
  it('counts present and late as attending', () => {
    const base = { id: '', studentId: '', classGroupId: '', date: '', recordedBy: '', recordedAt: '' };
    const attendanceSummary = summarise([{ ...base, status: 'present' }, { ...base, status: 'late' }, { ...base, status: 'absent' }, { ...base, status: 'excused' }]);
    expect(attendanceSummary.attendanceRate).toBe(0.5);
  });

  it('requires a changed status and a reason for corrections', () => {
    expect(validateCorrection('absent', 'absent', 'a long enough reason')).not.toBeNull();
    expect(validateCorrection('absent', 'late', 'short')).not.toBeNull();
    expect(validateCorrection('absent', 'late', 'Arrived 8:40 with parent')).toBeNull();
  });
});

describe('dates', () => {
  it('computes age correctly around birthdays, including 29 February', () => {
    expect(ageOn('2008-11-25', '2026-11-25')).toBe(18);
    expect(ageOn('2008-11-26', '2026-11-25')).toBe(17);
    expect(ageOn('2008-02-29', '2026-02-28')).toBe(17);
    expect(ageOn('2008-02-29', '2026-03-01')).toBe(18);
  });

  it('lists previous school days without weekends', () => {
    expect(previousSchoolDays('2026-11-23', 2)).toEqual(['2026-11-19', '2026-11-20']);
  });
});

describe('delivery', () => {
  it('keeps delivered, acknowledged and submitted distinct', () => {
    const assignment = { recipients: [
      { studentId: '1', deliveries: [{ guardianId: 'g', channel: 'push', status: 'delivered', updatedAt: '' }], acknowledgedAt: null, acknowledgedBy: null, submission: 'pending' },
      { studentId: '2', deliveries: [{ guardianId: 'g', channel: 'sms', status: 'sent', updatedAt: '' }], acknowledgedAt: 'x', acknowledgedBy: 'g', submission: 'pending' },
      { studentId: '3', deliveries: [{ guardianId: 'g', channel: 'push', status: 'failed', updatedAt: '' }, { guardianId: 'g', channel: 'sms', status: 'delivered', updatedAt: '' }], acknowledgedAt: 'x', acknowledgedBy: 'g', submission: 'submitted' },
    ] } as unknown as Assignment;
    expect(reachSummary(assignment)).toMatchObject({ recipients: 3, delivered: 2, awaitingReport: 1, failed: 0, acknowledged: 2, submitted: 1 });
  });

  it('builds the parent message and counts SMS segments', () => {
    const message = parentMessage({ subject: 'Phonics', title: 'Letters A to E', materials: 'pages 12 and 13', dueLabel: 'Friday', schoolName: 'BrightPath' });
    expect(message).toContain('Phonics assignment');
    expect(message).toContain('pages 12 and 13');
    expect(smsSegments('x'.repeat(160))).toBe(1);
    expect(smsSegments('x'.repeat(161))).toBe(2);
  });
});

describe('demo data consistency (PRD §10.2)', () => {
  const state = createDemoState();

  it('is deterministic', () => {
    expect(createDemoState().students.map((student) => student.nurturaId)).toEqual(state.students.map((student) => student.nurturaId));
  });

  it('gives every student at least one guardian and one parent three children', () => {
    for (const student of state.students) expect(state.guardians.some((guardian) => guardian.studentIds.includes(student.id))).toBe(true);
    expect(state.guardians.find((guardian) => guardian.id === 'grd-chioma-eze')?.studentIds).toHaveLength(3);
  });

  it('never lets submitted evidence reduce a balance', () => {
    const pending = state.evidence.filter((paymentEvidence) => paymentEvidence.status === 'submitted');
    expect(pending.length).toBeGreaterThan(0);
    for (const paymentEvidence of pending) {
      const paid = state.ledger.filter((ledgerEntry) => ledgerEntry.studentId === paymentEvidence.studentId && ledgerEntry.kind === 'payment');
      expect(paid).toHaveLength(0);
    }
  });

  it('has unique receipt numbers', () => {
    const receipts = state.ledger.flatMap((ledgerEntry) => (ledgerEntry.receiptNo ? [ledgerEntry.receiptNo] : []));
    expect(new Set(receipts).size).toBe(receipts.length);
  });
});

describe('demo api workflows', () => {
  it('confirms evidence by posting one payment with a receipt', async () => {
    const api = new DemoApi(0);
    const [paymentEvidence] = await api.evidence({ status: 'submitted' });
    const before = balanceOf(await api.ledger(paymentEvidence!.studentId));
    const receipt = await api.confirmEvidence(paymentEvidence!.id, 'stf-bursar');
    const after = await api.ledger(paymentEvidence!.studentId);
    expect(balanceOf(after)).toBe(before - paymentEvidence!.amountKobo);
    expect(after.filter((ledgerEntry) => ledgerEntry.receiptNo === receipt)).toHaveLength(1);
    await expect(api.confirmEvidence(paymentEvidence!.id, 'stf-bursar')).rejects.toThrow();
  });

  it('refuses to resubmit a register and keeps corrections with reasons', async () => {
    const api = new DemoApi(0);
    const register = await api.register('cg-n1a', '2026-11-25');
    expect(register.session).toBeNull();
    const marks = Object.fromEntries(register.students.map((student) => [student.id, 'present' as const]));
    await api.submitRegister('cg-n1a', '2026-11-25', marks, 'stf-cg-n1a');
    await expect(api.submitRegister('cg-n1a', '2026-11-25', marks, 'stf-cg-n1a')).rejects.toThrow();
    const after = await api.register('cg-n1a', '2026-11-25');
    await expect(api.correctEntry(after.entries[0]!.id, 'late', 'short', 'stf-principal-lekki')).rejects.toThrow();
    await api.correctEntry(after.entries[0]!.id, 'late', 'Arrived 8:40 with a parent', 'stf-principal-lekki');
    const corrected = await api.register('cg-n1a', '2026-11-25');
    expect(corrected.corrections).toHaveLength(1);
    expect(corrected.corrections[0]).toMatchObject({ previous: 'present', next: 'late' });
  });
});

describe('Nigerian academic calendar', () => {
  const { session } = createDemoState().school;

  it('runs September to July in three terms', () => {
    expect(session.terms.map((term) => term.name)).toEqual(['First Term', 'Second Term', 'Third Term']);
    expect(session.startsOn.slice(5, 7)).toBe('09');
    expect(session.nextSessionStartsOn.slice(5, 7)).toBe('09');
    for (let index = 1; index < 3; index++) expect(session.terms[index]!.startsOn > session.terms[index - 1]!.endsOn).toBe(true);
  });

  it('knows the week of term, mid-term breaks and holidays', () => {
    expect(positionIn(session, '2026-11-25')).toMatchObject({ kind: 'in_term', week: 11, weeks: 14 });
    expect(positionIn(session, '2026-10-28')).toMatchObject({ kind: 'mid_term_break', resumesOn: '2026-10-31' });
    const christmasDay = positionIn(session, '2026-12-25');
    expect(christmasDay).toMatchObject({ kind: 'holiday', nextStartsOn: '2027-01-11' });
    expect(termLabel(session, '2026-12-25')).toBe('First Term 2026/2027');
    expect(positionIn(session, '2027-08-10')).toMatchObject({ kind: 'holiday', nextStartsOn: '2027-09-13' });
  });

  it('promotes up the class ladder at the end of the session', () => {
    expect(nextSessionName('2026/2027')).toBe('2027/2028');
    expect(nextLevel('Nursery 1')).toBe('Nursery 2');
    expect(nextLevel('Primary 6')).toBe('JSS 1');
    expect(nextLevel('JSS 3')).toBe('SSS 1');
    expect(nextLevel('SSS 3')).toBeNull();
    const ss3 = createDemoState().classGroups.find((classGroup) => classGroup.level === 'SSS 3')!;
    expect(promotionFor(ss3).to).toBeNull();
    const n1a = createDemoState().classGroups.find((classGroup) => classGroup.id === 'cg-n1a')!;
    expect(promotionFor(n1a).to).toBe('Nursery 2A');
    expect(classLabel('Creche', 'A')).toBe('Creche A');
    expect(classLabel('JSS 1', 'A')).toBe('JSS 1A');
  });

  it('seeds a class for every level from Creche to SSS 3, each with its own subjects', () => {
    const { classGroups } = createDemoState();
    for (const level of LEVEL_LADDER) expect(classGroups.some((classGroup) => classGroup.level === level), level).toBe(true);
    for (const classGroup of classGroups) expect(classGroup.section).toBe(sectionOfLevel(classGroup.level));
    expect(subjectsFor('Creche')).not.toContain('Mathematics');
    expect(subjectsFor('Primary 5')).toContain('Agricultural Science');
    expect(subjectsFor('Primary 2')).not.toContain('Agricultural Science');
    expect(subjectsFor('SSS 2', 'Science')).toContain('Physics');
    expect(subjectsFor('SSS 2', 'Commercial')).toEqual(expect.arrayContaining(['Financial Accounting', 'Commerce']));
    expect(subjectsFor('SSS 2', 'Arts')).toContain('Literature in English');
    for (const stream of ['Science', 'Arts', 'Commercial'] as const) expect(subjectsFor('SSS 1', stream)).toEqual(expect.arrayContaining(['English Language', 'Mathematics']));
  });

  it('needs a stream before adding a senior secondary class', async () => {
    const api = new DemoApi(0);
    await expect(api.addClassGroup({ campusId: 'cmp-ikeja', level: 'SSS 1', arm: 'B', houseLabel: '' })).rejects.toThrow(/stream/);
    const classGroup = await api.addClassGroup({ campusId: 'cmp-ikeja', level: 'SSS 1', arm: 'B', houseLabel: 'Arts', stream: 'Arts' });
    expect(classGroup.displayName).toBe('SSS 1B – Arts');
    expect(classGroup.subjects).toContain('Government');
    await expect(api.addClassGroup({ campusId: 'cmp-ikeja', level: 'SSS 1', arm: 'B', houseLabel: '', stream: 'Arts' })).rejects.toThrow(/SSS 1B already exists/);
  });
});

describe('teachers with more than one class', () => {
  const { personas } = createDemoState();
  const funmi = personas.find((persona) => persona.id === 'p-teacher')!;
  const kunle = personas.find((persona) => persona.id === 'p-subject-teacher')!;

  it('separates class-teacher duties from subject teaching', () => {
    expect(teacherClassIds(funmi).sort()).toEqual(['cg-n1a', 'cg-n1b']);
    expect(formClassIds(funmi)).toEqual(['cg-n1a']);
    expect(subjectsTaught(funmi, 'cg-n1b')).toEqual(['Phonics']);
    expect(teacherClassIds(kunle).length).toBeGreaterThanOrEqual(4);
    expect(formClassIds(kunle)).toEqual(['cg-j1a']);
    expect(subjectsTaught(kunle, 'cg-s1a')).toContain('Mathematics');
  });
});

describe('grading', () => {
  const bands = DEFAULT_ASSESSMENT.bands;
  it('maps totals to bands at the boundaries', () => {
    expect(gradeFor(70, bands).grade).toBe('A');
    expect(gradeFor(69.5, bands).grade).toBe('B');
    expect(gradeFor(39, bands).grade).toBe('F');
    expect(gradeFor(0, bands).remark).not.toMatch(/fail|dull/i);
  });
  it('validates typed scores against the component maximum', () => {
    const assessmentComponent = DEFAULT_ASSESSMENT.components[0]!;
    expect(parseScore('', assessmentComponent)).toEqual({ value: null });
    expect(parseScore('14.5', assessmentComponent)).toEqual({ value: 14.5 });
    expect(parseScore('21', assessmentComponent).error).toBeTruthy();
    expect(parseScore('abc', assessmentComponent).error).toBeTruthy();
  });
  it('totals only what is entered and knows when a row is complete', () => {
    expect(totalOf({ ca1: 15, ca2: null, exam: null })).toEqual({ total: 15, complete: false });
    expect(totalOf({ ca1: 15, ca2: 16, exam: 40 })).toEqual({ total: 71, complete: true });
  });
});

describe('guardian communication lifecycle (PRD §4.7)', () => {
  const state = createDemoState();
  it('excludes families whose children have all left from general announcements', () => {
    const reach = reachOf({ type: 'school' }, state.students, state.guardians);
    expect(reach.guardians.some((guardian) => guardian.id === 'grd-folake-bello')).toBe(false);
    expect(reach.excludedNoActiveChild).toBe(1);
    expect(reach.guardians.some((guardian) => guardian.id === 'grd-chioma-eze')).toBe(true);
  });
  it('targets a class only to that class’s families', () => {
    const reach = reachOf({ type: 'class', classGroupId: 'cg-n1a' }, state.students, state.guardians);
    const n1a = state.students.filter((student) => student.classGroupId === 'cg-n1a' && student.status === 'active').map((student) => student.id);
    expect(reach.guardians.every((guardian) => guardian.studentIds.some((id) => n1a.includes(id)))).toBe(true);
  });
});

describe('demo api: results and communication', () => {
  it('rejects scores above the maximum and exam scores before the exam window', async () => {
    const api = new DemoApi(0);
    const rows = await api.scores('cg-j2a', 'Mathematics');
    const id = rows[0]!.studentId;
    await expect(api.saveScores('cg-j2a', 'Mathematics', [{ studentId: id, ca1: 25, ca2: null, exam: null }], 't')).rejects.toThrow();
    await expect(api.saveScores('cg-j2a', 'Mathematics', [{ studentId: id, ca1: 10, ca2: 10, exam: 50 }], 't')).rejects.toThrow(/examinations begin/);
    await api.saveScores('cg-j2a', 'Mathematics', [{ studentId: id, ca1: 12, ca2: 17, exam: null }], 't');
    expect((await api.scores('cg-j2a', 'Mathematics')).find((scoreRow) => scoreRow.studentId === id)).toMatchObject({ ca1: 12, ca2: 17 });
  });

  it('shows parents only announcements for their children', async () => {
    const api = new DemoApi(0);
    const forEze = await api.announcements({ guardianId: 'grd-chioma-eze' });
    expect(forEze.map((announcement) => announcement.id)).toEqual(expect.arrayContaining(['ann-001', 'ann-002', 'ann-004']));
    expect(forEze.some((announcement) => announcement.audience.type === 'staff')).toBe(false);
    expect(await api.announcements({ guardianId: 'grd-folake-bello' })).toHaveLength(0);
  });

  it('only lets a parent message the school about their own child', async () => {
    const api = new DemoApi(0);
    const someoneElse = (await api.students({ classGroupId: 'cg-n1b' }))[0]!;
    await expect(api.startConversation({ studentId: someoneElse.id, guardianId: 'grd-chioma-eze', to: { kind: 'office' }, subject: 'Hello', body: 'Test' })).rejects.toThrow();
  });
});

describe('school days', () => {
  const { session } = createDemoState().school;
  it('excludes weekends, mid-term breaks and holidays', () => {
    expect(isSchoolDay(session, '2026-11-25')).toBe(true);
    expect(isSchoolDay(session, '2026-11-28')).toBe(false); // Saturday
    expect(isSchoolDay(session, '2026-10-28')).toBe(false); // mid-term break
    expect(isSchoolDay(session, '2026-12-25')).toBe(false); // holiday
  });
});

describe('adult-student accounts (M9)', () => {
  it('never creates an account for anyone under 18, even in bulk', async () => {
    const api = new DemoApi(0);
    const eligible = await api.eligibleStudents(null);
    expect(eligible.every((student) => ageOn(student.dateOfBirth, '2026-11-25') >= 18)).toBe(true);
    const minor = (await api.students({ classGroupId: 'cg-n1a' }))[0]!;
    const chris = eligible.find((student) => student.firstName === 'Chris')!;
    const activationResult = await api.activateAccounts([minor.id, chris.id], 'in_person', 'stf-principal-ikeja');
    expect(activationResult.started).toEqual([chris.id]);
    expect((await api.studentAccounts()).some((studentAccount) => studentAccount.studentId === minor.id)).toBe(false);
  });

  it('gives each student their own code, shows it once, and locks after five wrong tries', async () => {
    const api = new DemoApi(0);
    const eligible = (await api.eligibleStudents(null)).filter((student) => student.dobVerified);
    const ids = eligible.map((student) => student.id);
    await api.activateAccounts(ids, 'in_person', 'stf-principal-ikeja');
    const codes = (await api.studentAccounts()).filter((studentAccount) => ids.includes(studentAccount.studentId)).map((studentAccount) => studentAccount.activations.at(-1)!.codeForDemo);
    expect(new Set(codes).size).toBe(codes.length);

    const chris = eligible.find((student) => student.firstName === 'Chris')!;
    const shown = await api.revealActivation(chris.id, 'stf-principal-ikeja');
    await expect(api.revealActivation(chris.id, 'stf-principal-ikeja')).rejects.toThrow(/already shown/);

    const base = { loginId: shown.loginId, password: 'a-long-password', contact: 'chris@example.com', confirm18: true, acceptTerms: true };
    for (let index = 0; index < 5; index++) await expect(api.redeemActivation({ ...base, code: 'WRONG-CODE' })).rejects.toThrow();
    await expect(api.redeemActivation({ ...base, code: shown.code })).rejects.toThrow(/Too many attempts/);
  });

  it('activates with the right code and the student sets their own credentials', async () => {
    const api = new DemoApi(0);
    const chris = (await api.eligibleStudents(null)).find((student) => student.firstName === 'Chris')!;
    await api.activateAccounts([chris.id], 'in_person', 'stf-principal-ikeja');
    const shown = await api.revealActivation(chris.id, 'stf-principal-ikeja');
    const id = await api.redeemActivation({ loginId: shown.loginId, code: shown.code, password: 'a-long-password', contact: 'chris@example.com', confirm18: true, acceptTerms: true });
    expect(id).toBe(chris.id);
    expect(api.adultStudentPersona(chris.id)?.role).toBe('adult_student');
    await expect(api.redeemActivation({ loginId: shown.loginId, code: shown.code, password: 'a-long-password', contact: 'x@y.co', confirm18: true, acceptTerms: true })).rejects.toThrow();
  });
});

describe('school settings validation (M3)', () => {
  it('rejects overlapping terms and grading that does not total 100', async () => {
    const api = new DemoApi(0);
    const school = await api.school();
    const terms = structuredClone(school.session.terms);
    terms[1].startsOn = '2026-12-01';
    await expect(api.updateTerms(terms)).rejects.toThrow(/must start after/);
    const components = school.assessment.components.map((component) => (component.key === 'exam' ? { ...component, max: 50 } : component));
    await expect(api.updateAssessment(components, school.assessment.bands)).rejects.toThrow(/add up to 100/);
    await expect(api.updateAssessment(school.assessment.components, [...school.assessment.bands.slice(0, -1), { min: 0, grade: 'F', remark: 'Dull' }])).rejects.toThrow(/constructive/);
  });

  it('moves a teaching assignment and the teacher persona follows', async () => {
    const api = new DemoApi(0);
    await api.setSubjectTeacher('cg-n1b', 'Phonics', 'stf-cg-n1b');
    expect(api.demoPersona('p-teacher')!.teaches!.some((teachingAssignment) => teachingAssignment.classGroupId === 'cg-n1b')).toBe(false);
  });
});

describe('support access (M10)', () => {
  it('records the school decision on a time-limited access request', async () => {
    const api = new DemoApi(0);
    const [supportTicket] = (await api.tickets()).filter((candidate) => candidate.accessRequest?.status === 'pending');
    await api.decideAccess(supportTicket!.id, true, 'stf-proprietor');
    const after = (await api.tickets()).find((ticket) => ticket.id === supportTicket!.id)!;
    expect(after.accessRequest).toMatchObject({ status: 'approved', decidedBy: 'stf-proprietor' });
    await expect(api.decideAccess(supportTicket!.id, false, 'stf-proprietor')).rejects.toThrow();
  });
});

describe('staff management and classes', () => {
  it('lets one teacher handle two classes and every subject in them', async () => {
    const api = new DemoApi(0);
    const teaching = await api.teaching();
    for (const classId of ['cg-p1a', 'cg-p2a']) {
      const classGroup = (await api.classGroups()).find((candidate) => candidate.id === classId)!;
      expect(classGroup.classTeacherId).toBe('stf-cg-p1a');
      for (const subject of classGroup.subjects) expect(teaching.find((teachingAssignment) => teachingAssignment.classGroupId === classId && teachingAssignment.subject === subject)?.staffId).toBe('stf-cg-p1a');
    }
  });

  it('includes non-teaching staff in the staff list', async () => {
    const api = new DemoApi(0);
    const staff = await api.staff();
    expect(staff.filter((staffMember) => staffMember.role === 'Non-teaching').length).toBeGreaterThan(0);
    // Non-teaching staff have no login, except house parents, who take boarding roll calls.
    expect(staff.filter((staffMember) => staffMember.role === 'Non-teaching' && !staffMember.title.startsWith('House')).every((staffMember) => !staffMember.hasLogin)).toBe(true);
  });

  it('gives a class teacher every subject in one action', async () => {
    const api = new DemoApi(0);
    await api.setSubjectTeacher('cg-n1b', 'Phonics', 'stf-cg-n1a');
    await api.assignAllSubjectsToClassTeacher('cg-n1b');
    const teaching = (await api.teaching()).filter((teachingAssignment) => teachingAssignment.classGroupId === 'cg-n1b' && teachingAssignment.subject);
    expect(teaching.every((teachingAssignment) => teachingAssignment.staffId === 'stf-cg-n1b')).toBe(true);
  });

  it('has a teacher for every subject, including specialists', async () => {
    const api = new DemoApi(0);
    const teaching = await api.teaching();
    const who = (classGroup: string, subject: string) => teaching.find((teachingAssignment) => teachingAssignment.classGroupId === classGroup && teachingAssignment.subject === subject)?.staffId;
    for (const classGroup of await api.classGroups()) for (const subject of classGroup.subjects) expect(who(classGroup.id, subject), `${classGroup.id} ${subject}`).toBeTruthy();
    expect(who('cg-j2a', 'Computer Studies')).toBe('stf-ict-ikeja');
    expect(who('cg-s3a', 'Further Mathematics')).toBe('stf-fmaths-ikeja');
    expect(who('cg-s3a', 'Mathematics')).toBe('stf-maths-ikeja');
    expect(who('cg-p4b', 'Computer Studies')).toBe('stf-ict-lekki');
  });

  it('keeps assistant form teachers when the lead class teacher changes', async () => {
    const api = new DemoApi(0);
    const forms = async () => (await api.teaching()).filter((teachingAssignment) => teachingAssignment.classGroupId === 'cg-n1a' && teachingAssignment.kind === 'class_teacher').map((teachingAssignment) => teachingAssignment.staffId).sort();
    expect(await forms()).toEqual(['stf-asst-n1a', 'stf-cg-n1a']);
    await api.updateClassGroup('cg-n1a', { classTeacherId: 'stf-cg-n1b' }, 'stf-proprietor');
    expect(await forms()).toEqual(['stf-asst-n1a', 'stf-cg-n1b']);
    // Promoting the assistant to lead must not list them twice.
    await api.updateClassGroup('cg-n1a', { classTeacherId: 'stf-asst-n1a' }, 'stf-proprietor');
    expect(await forms()).toEqual(['stf-asst-n1a']);
  });

  it('refuses overlapping leave and needs a reason to decline', async () => {
    const api = new DemoApi(0);
    await expect(api.requestLeave({ staffId: 'stf-cg-p4b', type: 'annual', startsOn: '2026-12-03', endsOn: '2026-12-04', reason: 'Family visit' })).rejects.toThrow(/already have leave/);
    const [pending] = (await api.leaveRequests({})).filter((leaveRequest) => leaveRequest.status === 'pending');
    await expect(api.decideLeave(pending!.id, false, '', 'stf-principal-lekki')).rejects.toThrow();
    await api.decideLeave(pending!.id, true, '', 'stf-principal-lekki');
    expect((await api.leaveRequests({})).find((leaveRequest) => leaveRequest.id === pending!.id)?.status).toBe('approved');
  });

  it('shows approved leave on the staff sign-in sheet', async () => {
    const api = new DemoApi(0);
    const today = await api.staffAttendance('2026-11-25');
    expect(today.find((staffAttendance) => staffAttendance.staffId === 'stf-cg-n1b')?.status).toBe('on_leave');
  });

  it('will not end the employment of someone who is still a class teacher', async () => {
    const api = new DemoApi(0);
    await expect(api.updateStaff('stf-cg-p1a', { employmentStatus: 'ended' })).rejects.toThrow(/class teacher/);
  });

  it('reports workload including outstanding score entry', async () => {
    const api = new DemoApi(0);
    const kunle = (await api.workload(null)).find((workload) => workload.staffId === 'stf-cg-j1a')!;
    expect(kunle.classes.length).toBeGreaterThanOrEqual(4);
    expect(kunle.outstandingScores).toBeGreaterThan(0); // JSS2A Mathematics second CA not yet entered
  });

  it('counts school days for leave', () => {
    const { session } = createDemoState().school;
    expect(countSchoolDays('2026-11-27', '2026-11-30', (isoDate) => isSchoolDay(session, isoDate))).toBe(2); // Fri + Mon
  });
});

describe('communication (M11)', () => {
  const communicationHours = DEFAULT_COMMUNICATION_HOURS; // 07:30–16:30, Monday to Friday, Lagos time

  it('knows communication hours in Lagos time and when they next open', () => {
    expect(withinHours(communicationHours, '2026-11-25T09:00:00+01:00')).toBe(true); // Wednesday morning
    expect(withinHours(communicationHours, '2026-11-25T07:00:00Z')).toBe(true); // 08:00 in Lagos
    expect(withinHours(communicationHours, '2026-11-25T16:30:00+01:00')).toBe(false); // closing time is exclusive
    expect(withinHours(communicationHours, '2026-11-28T10:00:00+01:00')).toBe(false); // Saturday
    expect(nextOpening(communicationHours, '2026-11-25T20:00:00+01:00')).toEqual({ date: '2026-11-26', time: '07:30', weekday: 'Thursday' });
    expect(nextOpening(communicationHours, '2026-11-25T06:00:00+01:00')).toEqual({ date: '2026-11-25', time: '07:30', weekday: 'Wednesday' });
    expect(nextOpening(communicationHours, '2026-11-27T18:00:00+01:00')).toEqual({ date: '2026-11-30', time: '07:30', weekday: 'Monday' });
    expect(validateHours({ startsAt: '17:00', endsAt: '08:00', days: [1] })).toMatch(/after/);
    expect(validateHours({ ...communicationHours, days: [] })).toMatch(/day/);
  });

  it('lets parents message any of their child’s teachers, and nobody else', async () => {
    const api = new DemoApi(0);
    const ifeoma = (await api.students({ classGroupId: 'cg-j2a' })).find((student) => student.lastName === 'Eze')!;
    const contacts = await api.messageableStaff(ifeoma.id);
    expect(contacts.map((contact) => contact.staffId)).toEqual(expect.arrayContaining(['stf-cg-j2a', 'stf-cg-j1a', 'stf-ict-ikeja']));
    expect(contacts[0]!.label).toMatch(/Class teacher/);
    const start = (staffId: string) => api.startConversation({ studentId: ifeoma.id, guardianId: 'grd-chioma-eze', to: { kind: 'staff', staffId }, subject: 'Computer Studies', body: 'Hello' });
    await expect(start('stf-cg-n1a')).rejects.toThrow(/teachers who teach your child/);
    const conversation = await start('stf-ict-ikeja');
    expect((await api.conversations({ staffId: 'stf-ict-ikeja' })).map((listedConversation) => listedConversation.id)).toContain(conversation.id);
  });

  it('tracks read receipts, ownership, resolution and reopening', async () => {
    const api = new DemoApi(0);
    const get = async () => (await api.conversations({ officeCampusId: 'cmp-lekki' })).find((conversation) => conversation.id === 'cnv-007')!;
    expect((await get()).ownerId).toBeNull();
    await api.markRead('cnv-007', { type: 'staff' });
    expect((await get()).messages[0]!.readAt).toBeTruthy();
    await api.sendMessage('cnv-007', { type: 'staff', id: 'stf-admin-lekki' }, 'Noted. We will update the bus route from Monday.');
    expect((await get()).ownerId).toBe('stf-admin-lekki'); // replying takes ownership
    await expect(api.assignConversation('cnv-007', 'stf-cg-j1a')).rejects.toThrow(/campus/);
    await api.resolveConversation('cnv-007');
    expect((await get()).status).toBe('resolved');
    const guardianId = (await get()).guardianId;
    await expect(api.sendMessage('cnv-007', { type: 'guardian', id: 'grd-chioma-eze' }, 'Hi')).rejects.toThrow(/not yours/);
    await api.sendMessage('cnv-007', { type: 'guardian', id: guardianId }, 'Thank you. One more question…');
    expect((await get()).status).toBe('open');
  });

  it('escalates to the head of the child’s campus, once', async () => {
    const api = new DemoApi(0);
    await expect(api.escalateConversation('cnv-004', { type: 'staff', id: 'stf-cg-j1a' }, 'no')).rejects.toThrow(/why/);
    await api.escalateConversation('cnv-004', { type: 'staff', id: 'stf-cg-j1a' }, 'Parent asks for a learning-support plan.');
    expect((await api.conversations({ staffId: 'stf-principal-ikeja' })).map((conversation) => conversation.id)).toContain('cnv-004');
    await expect(api.escalateConversation('cnv-004', { type: 'staff', id: 'stf-cg-j1a' }, 'Again please')).rejects.toThrow(/already/);
  });

  it('reports counts for leaders without exposing content', async () => {
    const api = new DemoApi(0);
    const report = await api.communicationReport('cmp-lekki');
    expect(report.unownedOffice).toBe(1);
    expect(report.escalated).toBe(1);
    expect(report.awaitingByHandler.find((handler) => handler.staffId === 'office')?.count).toBe(1);
    expect(JSON.stringify(report)).not.toMatch(/textbook|bus/i);
  });

  it('handles meeting requests from offer to confirmation', async () => {
    const api = new DemoApi(0);
    const amara = (await api.students({ classGroupId: 'cg-n1a' })).find((student) => student.lastName === 'Eze')!;
    const base = { studentId: amara.id, guardianId: 'grd-chioma-eze', staffId: 'stf-cg-n1a', reason: 'Reading progress', mode: 'in_person' as const };
    await expect(api.requestMeeting({ ...base, slots: [{ date: '2026-11-28', time: '10:00' }] })).rejects.toThrow(/not a school day/);
    await expect(api.requestMeeting({ ...base, slots: [{ date: '2026-11-26', time: '18:00' }] })).rejects.toThrow(/between/);
    await expect(api.requestMeeting({ ...base, staffId: 'stf-cg-j1a', slots: [{ date: '2026-11-26', time: '15:00' }] })).rejects.toThrow(/teachers/);
    const meetingRequest = await api.requestMeeting({ ...base, slots: [{ date: '2026-11-26', time: '15:00' }, { date: '2026-11-27', time: '14:00' }] });
    await expect(api.respondMeeting(meetingRequest.id, 'stf-cg-n1a', { slot: { date: '2026-11-26', time: '09:00' } })).rejects.toThrow(/offered/);
    await expect(api.respondMeeting(meetingRequest.id, 'stf-cg-n1b', { slot: meetingRequest.slots[0]! })).rejects.toThrow(/not found/);
    await api.respondMeeting(meetingRequest.id, 'stf-cg-n1a', { slot: meetingRequest.slots[1]! });
    const after = (await api.meetings({ guardianId: 'grd-chioma-eze' })).find((meeting) => meeting.id === meetingRequest.id)!;
    expect(after).toMatchObject({ status: 'confirmed', confirmedSlot: { date: '2026-11-27', time: '14:00' } });
    await expect(api.respondMeeting(meetingRequest.id, 'stf-cg-n1a', { decline: 'Sorry, away' })).rejects.toThrow(/already/);
  });
});

describe('timetable (M12)', () => {
  const state = createDemoState();
  const joint = combinedClasses(state.classGroups);

  it('gives every class a full, clash-free week', () => {
    for (const classGroup of state.classGroups) {
      expect(Object.values(weeklyPeriods(classGroup.subjects)).reduce((total, periods) => total + periods, 0)).toBe(WEEKLY_PERIODS);
      expect(state.timetable.filter((timetableSlot) => timetableSlot.classGroupId === classGroup.id).length, classGroup.id).toBe(WEEKLY_PERIODS);
    }
    for (const timetableSlot of state.timetable) expect(clashFor(state.timetable, timetableSlot, joint), `${timetableSlot.classGroupId} ${timetableSlot.day}/${timetableSlot.period}`).toBeNull();
    for (const timetableSlot of state.timetable) expect(timetableSlot.staffId).toBe(teacherFor(state.teaching, timetableSlot.classGroupId, timetableSlot.subject));
  });

  it('teaches a combined class together: one teacher, Primary 1A and 2A at once', () => {
    const week = (id: string) => state.timetable.filter((timetableSlot) => timetableSlot.classGroupId === id).map((timetableSlot) => `${timetableSlot.day}|${timetableSlot.period}|${timetableSlot.subject}`).sort();
    expect(week('cg-p2a')).toEqual(week('cg-p1a'));
    expect(joint('cg-p1a', 'cg-p2a')).toBe(true);
    expect(joint('cg-j1a', 'cg-j2a')).toBe(false);
  });

  it('refuses a change that would put a teacher in two classes at once', async () => {
    const api = new DemoApi(0);
    const kunle = (await api.timetable({ staffId: 'stf-cg-j1a' })).find((timetableSlot) => timetableSlot.classGroupId === 'cg-j1a')!;
    // JSS 2A Mathematics is also Kunle's: putting it at the same time is a clash.
    await expect(api.setTimetableSlot('cg-j2a', kunle.day, kunle.period, 'Mathematics', 'stf-principal-ikeja')).rejects.toThrow(/Kunle Fashola is teaching/);
    await expect(api.setTimetableSlot('cg-j2a', kunle.day, kunle.period, 'Physics', 'stf-principal-ikeja')).rejects.toThrow(/does not take/);
    await api.setTimetableSlot('cg-j2a', kunle.day, kunle.period, null, 'stf-principal-ikeja');
    expect((await api.timetable({ classGroupId: 'cg-j2a' })).some((timetableSlot) => timetableSlot.day === kunle.day && timetableSlot.period === kunle.period)).toBe(false);
  });
});

describe('admissions (M12)', () => {
  it('normalises Nigerian phone numbers and guards the pipeline', () => {
    expect(normalisePhone('0803 123 4567')).toBe('+2348031234567');
    expect(normalisePhone('+234 803-123-4567')).toBe('+2348031234567');
    expect(normalisePhone('12345')).toBeNull();
    expect(canMove('applied', 'assessment')).toBe(true);
    expect(canMove('applied', 'enrolled')).toBe(false);
    expect(canMove('enrolled', 'withdrawn')).toBe(false);
    expect(typicalAge('Primary 1')).toBe(6);
  });

  it('enrols an accepted sibling: student created, parent linked, fees raised', async () => {
    const api = new DemoApi(0);
    await expect(api.enrolApplicant('app-001', 'cg-n1a', 'stf-principal-lekki')).rejects.toThrow(/Creche class/);
    const studentId = await api.enrolApplicant('app-001', 'cg-cra', 'stf-principal-lekki');
    const chioma = (await api.guardians(studentId))[0]!;
    expect(chioma.id).toBe('grd-chioma-eze');
    expect(chioma.studentIds).toHaveLength(4);
    expect((await api.ledger(studentId)).filter((ledgerEntry) => ledgerEntry.kind === 'invoice')).toHaveLength(3);
    const app = (await api.applications('cmp-lekki')).find((admissionApplication) => admissionApplication.id === 'app-001')!;
    expect(app).toMatchObject({ status: 'enrolled', enrolledStudentId: studentId });
    await expect(api.enrolApplicant('app-001', 'cg-cra', 'stf-principal-lekki')).rejects.toThrow(/accepted/);
  });

  it('validates new applications and refuses duplicates', async () => {
    const api = new DemoApi(0);
    const base = {
      campusId: 'cmp-lekki', levelSought: 'Nursery 1', child: { firstName: 'Ada', lastName: 'Obi', dateOfBirth: '2022-05-01', sex: 'F' as const },
      guardian: { fullName: 'Ngozi Obi', relationship: 'Mother' as const, phone: '0805 555 1234', email: null }, previousSchool: null, notes: null,
    };
    await expect(api.createApplication({ ...base, guardian: { ...base.guardian, phone: '555' } }, 'stf-admin-lekki')).rejects.toThrow(/mobile number/);
    await expect(api.createApplication({ ...base, levelSought: 'SSS 1' }, 'stf-admin-lekki')).rejects.toThrow(/stream/);
    const admissionApplication = await api.createApplication(base, 'stf-admin-lekki');
    expect(admissionApplication.guardian.phone).toBe('+2348055551234');
    await expect(api.createApplication(base, 'stf-admin-lekki')).rejects.toThrow(/already an open application/);
    await expect(api.recordAssessment(admissionApplication.id, 70, '')).rejects.toThrow(/Book the assessment/);
    await expect(api.scheduleAssessment(admissionApplication.id, { date: '2026-11-28', time: '09:00' }, 'stf-principal-lekki')).rejects.toThrow(/school day/);
    await api.scheduleAssessment(admissionApplication.id, { date: '2026-11-26', time: '09:00' }, 'stf-principal-lekki');
    await expect(api.recordAssessment(admissionApplication.id, 70, '')).rejects.toThrow(/after the assessment/);
    await expect(api.decideApplication(admissionApplication.id, 'declined', '', 'stf-principal-lekki')).rejects.toThrow(/reason/);
  });
});

describe('lesson plans (M12)', () => {
  const plan = { staffId: 'stf-cg-j1a', classGroupId: 'cg-j1a', subject: 'Mathematics', weekStarting: '2026-12-07', topic: 'Exam week revision', objectives: 'Pupils answer past questions confidently.', activities: 'Timed practice, then corrections in pairs.', resources: 'Past papers', evaluation: 'Marked practice paper' };

  it('lets teachers plan only what they teach, and locks plans under review', async () => {
    const api = new DemoApi(0);
    await expect(api.saveLessonPlan({ ...plan, subject: 'Physics', classGroupId: 'cg-s2a' }, false)).rejects.toThrow(/subjects you teach/);
    await expect(api.saveLessonPlan({ ...plan, objectives: 'short' }, true)).rejects.toThrow(/objectives/);
    await api.saveLessonPlan(plan, true);
    await expect(api.saveLessonPlan(plan, false)).rejects.toThrow(/with your reviewer/);
  });

  it('returns with a comment, then approves the resubmission', async () => {
    const api = new DemoApi(0);
    await api.saveLessonPlan(plan, true);
    const id = (await api.lessonPlans({ staffId: 'stf-cg-j1a', weekStarting: '2026-12-07' }))[0]!.id;
    await expect(api.reviewLessonPlan(id, false, '', 'stf-principal-ikeja')).rejects.toThrow(/what to change/);
    await expect(api.reviewLessonPlan(id, true, '', 'stf-cg-j1a')).rejects.toThrow(/own plan/);
    await api.reviewLessonPlan(id, false, 'Add the marking scheme.', 'stf-principal-ikeja');
    await api.saveLessonPlan({ ...plan, resources: 'Past papers and marking scheme' }, true);
    await api.reviewLessonPlan(id, true, '', 'stf-principal-ikeja');
    expect((await api.lessonPlans({ staffId: 'stf-cg-j1a', weekStarting: '2026-12-07' }))[0]).toMatchObject({ status: 'approved', reviewedBy: 'stf-principal-ikeja' });
  });
});

describe('student development (M13)', () => {
  it('applies published criteria and explains them', () => {
    const category = { id: 'x', name: 'Academic', description: '', kind: 'rule' as const, rule: { averageMin: 80, attendanceMin: 90 }, visibility: 'private' as const };
    expect(checkRule(category, { attendance: 95, average: 84.5, previousAverage: null })).toEqual({ eligible: true, reason: 'attendance 95% (needs 90%); CA average 84.5% (needs 80%)' });
    expect(checkRule(category, { attendance: 85, average: 90, previousAverage: null }).eligible).toBe(false);
    expect(checkRule(category, { attendance: null, average: 90, previousAverage: null })).toEqual({ eligible: false, reason: 'Not enough attendance data' });
    expect(checkRule({ ...category, rule: { improvementMin: 10 } }, { attendance: 90, average: 71, previousAverage: 60 }).eligible).toBe(true);
    expect(labelWarnings('He is lazy and will never finish')).toEqual(['never', 'lazy']);
    expect(labelWarnings('She finished the task early')).toEqual([]);
  });

  it('keeps observations revisable, scoped to teachers, and hides staff-only ones from parents', async () => {
    const api = new DemoApi(0);
    const amara = (await api.students({ classGroupId: 'cg-n1a' })).find((student) => student.lastName === 'Eze')!;
    const input = { studentId: amara.id, category: 'Leadership', context: 'Tidy-up time', description: 'Amara organised her table to pack away the blocks quickly.', nextStep: '', visibility: 'staff' as const };
    await expect(api.addObservation(input, 'stf-cg-j1a')).rejects.toThrow(/children you teach/);
    await api.addObservation(input, 'stf-cg-n1a');
    const mine = (await api.observations({ studentId: amara.id })).find((observation) => observation.context === 'Tidy-up time')!;
    expect((await api.observations({ guardianId: 'grd-chioma-eze' })).some((observation) => observation.id === mine.id)).toBe(false);
    await api.reviseObservation(mine.id, { description: 'Amara organised her table group to pack away the blocks quickly and kindly.', nextStep: 'Table monitor next week.', visibility: 'parents' }, 'stf-cg-n1a');
    const shared = (await api.observations({ guardianId: 'grd-chioma-eze' })).find((observation) => observation.id === mine.id)!;
    expect(shared.revisions).toEqual([]); // parents see the current version only
    expect((await api.observations({ studentId: amara.id })).find((observation) => observation.id === mine.id)!.revisions).toHaveLength(1);
  });

  it('suggests awards from criteria, but only leadership decides', async () => {
    const api = new DemoApi(0);
    const addedCount = await api.checkEligibility('rc-attendance', 'cmp-lekki', 'stf-principal-lekki');
    expect(addedCount).toBeGreaterThan(0);
    expect(await api.checkEligibility('rc-attendance', 'cmp-lekki', 'stf-principal-lekki')).toBe(0); // no duplicates
    const recognition = (await api.recognitions({ campusId: 'cmp-lekki' })).find((candidate) => candidate.status === 'suggested')!;
    expect(recognition.reason).toMatch(/attendance 100%/);
    await expect(api.decideRecognition(recognition.id, true, '', 'stf-cg-n1a')).rejects.toThrow(/leadership/);
    await expect(api.decideRecognition(recognition.id, false, '', 'stf-principal-lekki')).rejects.toThrow(/why/);
    await api.decideRecognition(recognition.id, true, '', 'stf-principal-lekki');
    await expect(api.decideRecognition(recognition.id, true, '', 'stf-principal-lekki')).rejects.toThrow(/already/);
  });

  it('shares portfolio items only with a parent’s consent', async () => {
    const api = new DemoApi(0);
    await expect(api.respondPortfolioConsent('pf-002', { guardianId: 'grd-folake-bello' }, true)).rejects.toThrow(/parent or guardian/);
    await api.respondPortfolioConsent('pf-002', { guardianId: 'grd-chioma-eze' }, false);
    expect((await api.portfolio({ guardianId: 'grd-chioma-eze' })).find((portfolioItem) => portfolioItem.id === 'pf-002')!.consent).toBe('refused');
    // An adult student decides for themselves.
    const zainab = (await api.personas()).find((persona) => persona.id === 'p-adult-student')!.studentId!;
    await api.requestPortfolioConsent('pf-003');
    await api.respondPortfolioConsent('pf-003', { studentId: zainab }, true);
    expect((await api.portfolio({ studentId: zainab }))[0]!.consent).toBe('granted');
  });
});

describe('boarding (M14)', () => {
  it('pre-marks boarders on exeat and flags overdue returns', () => {
    const exeats = [{ id: 'e', studentId: 'a', guardianId: 'g', reason: 'x', leaveOn: '2026-11-20', returnOn: '2026-11-24', collector: { fullName: 'X', relationship: 'Mother', phone: '+2348030000000' }, status: 'out' as const, createdAt: '' }];
    expect(defaultRoll(['a', 'b'], exeats, '2026-11-22')).toEqual([{ studentId: 'a', status: 'on_exeat' }, { studentId: 'b', status: 'present' }]);
    expect(defaultRoll(['a'], exeats, '2026-11-24')[0]!.status).toBe('present'); // due back that day
    expect(isOverdue(exeats[0]!, '2026-11-25')).toBe(true);
    expect(isOverdue({ ...exeats[0]!, status: 'returned' }, '2026-11-25')).toBe(false);
  });

  it('raises a missing-student alert for anyone absent without an exeat', async () => {
    const api = new DemoApi(0);
    const [house] = await api.houses('cmp-ikeja');
    const entries = house!.studentIds.map((studentId, index) => ({ studentId, status: (index === 0 ? 'absent' : 'present') as 'absent' | 'present' }));
    await expect(api.submitRoll(house!.id, DEMO_TODAY, 'night', entries.slice(1), 'stf-housemother-ikeja')).rejects.toThrow(/every boarder/);
    await expect(api.submitRoll(house!.id, DEMO_TODAY, 'night', entries.map((rollEntry, index) => (index === 1 ? { ...rollEntry, status: 'on_exeat' as const } : rollEntry)), 'stf-housemother-ikeja')).rejects.toThrow(/approved exeat/);
    expect(await api.submitRoll(house!.id, DEMO_TODAY, 'night', entries, 'stf-housemother-ikeja')).toBe(1);
    await expect(api.submitRoll(house!.id, DEMO_TODAY, 'night', entries, 'stf-housemother-ikeja')).rejects.toThrow(/already been taken/);
    const alert = (await api.missingAlerts('cmp-ikeja')).find((missingAlert) => missingAlert.status === 'open')!;
    expect(alert.notified.map((notification) => notification.who)).toEqual(['House parent', 'Principal', 'Parents (call and SMS)']);
    await expect(api.resolveAlert(alert.id, 'ok', 'stf-housemother-ikeja')).rejects.toThrow(/where/);
    await api.resolveAlert(alert.id, 'Found in the library with the prep teacher.', 'stf-housemother-ikeja');
  });

  it('runs an exeat from request to gate to return, releasing only to the named collector', async () => {
    const api = new DemoApi(0);
    const ifeoma = (await api.students({ classGroupId: 'cg-j2a' })).find((student) => student.lastName === 'Eze')!;
    const exeatRequest = { studentId: ifeoma.id, guardianId: 'grd-chioma-eze', reason: 'Dental appointment', leaveOn: '2026-12-02', returnOn: '2026-12-03', collector: { fullName: 'Chioma Eze', relationship: 'Mother', phone: '0803 123 4567' } };
    await expect(api.requestExeat({ ...exeatRequest, leaveOn: DEMO_TODAY })).rejects.toThrow(/a day ahead/);
    await expect(api.requestExeat({ ...exeatRequest, leaveOn: '2026-11-28' })).rejects.toThrow(/already an exeat/); // overlaps the wedding request
    await api.requestExeat(exeatRequest);
    const amara = (await api.students({ classGroupId: 'cg-n1a' })).find((student) => student.lastName === 'Eze')!;
    await expect(api.requestExeat({ ...exeatRequest, studentId: amara.id })).rejects.toThrow(/day student/);
    // The seeded wedding exeat: approve, then gate check.
    await api.decideExeat('exe-001', true, '', 'stf-principal-ikeja');
    await expect(api.checkOutExeat('exe-001', true, 'stf-security-ikeja')).rejects.toThrow(/starts on/);
    const overdue = (await api.exeats({ campusId: 'cmp-ikeja' })).find((exeat) => exeat.id === 'exe-002')!;
    expect(isOverdue(overdue, DEMO_TODAY)).toBe(true);
    await api.checkInExeat('exe-002');
    expect((await api.exeats({ campusId: 'cmp-ikeja' })).find((exeat) => exeat.id === 'exe-002')!.status).toBe('returned');
  });
});

describe('CBT and ExamPrep (M15)', () => {
  const lagosTime = (hoursMinutes: string) => `2026-11-25T${hoursMinutes}:00+01:00`;
  const lagosEpochMs = (hoursMinutes: string) => Date.parse(lagosTime(hoursMinutes));
  const deskToken = async (api: DemoApi, deskNumber: number) => (await api.examDevices('cmp-ikeja')).find((device) => device.label === `CBT room, desk ${deskNumber}`)!.token;
  const nameOf = async (api: DemoApi, studentId: string) => { const student = (await api.students({ includeLeft: true })).find((candidate) => candidate.id === studentId)!; return `${student.firstName} ${student.lastName}`; };
  const objective = (overrides: Partial<Question> = {}): Question => ({ id: 'pick-one', kind: 'objective', subject: 'Mathematics', level: 'SSS 3', topic: 'Algebra', stem: 'Pick', options: ['a', 'b', 'c', 'd'], answer: 2, marks: 1, explanation: '', authorId: 'x', ...overrides });

  it('caps every deadline at the hard close and refuses late answers', () => {
    const sitting = { hardCloseAt: lagosTime('10:40') };
    expect(deadlineFor(lagosTime('10:01'), { durationMinutes: 25 }, 0, sitting)).toBe(new Date(lagosEpochMs('10:26')).toISOString());
    expect(deadlineFor(lagosTime('10:14'), { durationMinutes: 25 }, 600, sitting)).toBe(new Date(lagosEpochMs('10:40')).toISOString()); // extension capped
    expect(acceptsAnswer(lagosTime('10:26'), lagosEpochMs('10:26') + 4000)).toBe(true);
    expect(acceptsAnswer(lagosTime('10:26'), lagosEpochMs('10:26') + 6000)).toBe(false);
    expect(shuffled(['a', 'b', 'c', 'd'], 'x')).toEqual(shuffled(['a', 'b', 'c', 'd'], 'x'));
  });

  it('marks objective and gap answers itself and leaves written answers to a teacher', () => {
    const gap = objective({ id: 'fill-in', kind: 'gap', stem: 'A noun is the name of a person, ___, animal or ___.', options: [], answer: undefined, gapAnswers: [['place'], ['thing', 'object']], marks: 2 });
    const theory = objective({ id: 'define', kind: 'theory', stem: 'Define a noun.', options: [], answer: undefined, marks: 4 });
    expect(blankCount(gap.stem)).toBe(2);
    expect(autoMarks(objective(), 2)).toBe(1);
    expect(autoMarks(objective(), 1)).toBe(0);
    expect(autoMarks(gap, ['  Place. ', 'OBJECT'])).toBe(2); // case, spaces and a full stop don't matter; alternatives accepted
    expect(autoMarks(gap, ['place', 'animal'])).toBe(1);
    expect(autoMarks(theory, 'A naming word.')).toBeNull(); // a teacher marks it
    expect(autoMarks(theory, '   ')).toBe(0); // blank scores 0 without marking
    expect(scoreOf({ 'pick-one': 2, 'fill-in': ['place', 'thing'], define: 'A naming word.' }, [objective(), gap, theory], { define: 3 })).toBe(6);
    expect(maxMarks([objective(), gap, theory])).toBe(7);
    expect(awaitingMarking({ define: 'A naming word.' }, [objective(), gap, theory]).map((question) => question.id)).toEqual(['define']);
    expect(answerFits(gap, ['place'])).toBe(false); // one entry per blank
    expect(answerFits(objective({ options: ['a', 'b', 'c', 'd', 'e'] }), 4)).toBe(true); // A–E
    expect(answerFits(theory, 'x'.repeat(6001))).toBe(false);
  });

  it('finds a candidate by first and last name in any order, ignoring case and accents', () => {
    const candidates = [{ firstName: 'Adébáyọ̀', lastName: 'Ogunleye' }, { firstName: 'Chioma', middleName: 'Ada', lastName: 'Obi' }, { firstName: 'Chioma', lastName: 'Okafor' }];
    expect(matchCandidates('ogunleye adebayo', candidates)).toHaveLength(1);
    expect(matchCandidates('Chioma Ada Obi', candidates)).toHaveLength(1);
    expect(matchCandidates('Chioma', candidates)).toHaveLength(0); // first and last name are both needed
    expect(matchCandidates('Chioma Okafor Obi', candidates)).toHaveLength(0);
    expect(samePassword(' jamb-maths-25 ', 'JAMB-MATHS-25')).toBe(true);
  });

  it('keeps rich text as safe plain text', () => {
    expect(parseRichText('**Define** a ==noun==, $x^2$ and *one* \\$5 note')).toEqual([
      { kind: 'bold', text: 'Define' }, { kind: 'text', text: ' a ' }, { kind: 'highlight', text: 'noun' }, { kind: 'text', text: ', ' }, { kind: 'math', text: 'x^2' },
      { kind: 'text', text: ' and ' }, { kind: 'italic', text: 'one' }, { kind: 'text', text: ' $5 note' },
    ]);
    expect(plainText('<b>**hi**</b>')).toBe('<b>hi</b>'); // HTML stays text, never markup
  });

  it('lets candidates sign in at a registered desk with the exam password and their name', async () => {
    const api = new DemoApi(0);
    await expect(api.desk('not-a-desk')).rejects.toThrow(/not registered/);
    const busyDesk = await api.desk(await deskToken(api, 1));
    expect(busyDesk.phase).toBe('exam');
    expect(JSON.stringify(busyDesk)).not.toMatch(/"answer"|explanation|gapAnswers|markingGuide/); // no answer keys on the candidate's screen
    const token = await deskToken(api, 10);
    expect((await api.desk(token)).phase).toBe('sign_in');
    const console = await api.sittingConsole('sit-002', 'stf-maths-ikeja');
    expect(console.sitting.password).toBe('JAMB-MATHS-25');
    expect(JSON.stringify(await api.sittings('cmp-ikeja'))).not.toMatch(/JAMB-MATHS-25/); // only the console shows the password
    await expect(api.sittingConsole('sit-002', 'stf-bursar')).rejects.toThrow(/invigilators/);
    const studentId = console.candidates.find((candidate) => !candidate.attempt)!.studentId;
    const [first, last] = (await nameOf(api, studentId)).split(' ');
    await expect(api.deskSignIn(token, 'WRONG-PASS', `${first} ${last}`)).rejects.toThrow(/couldn’t find you/);
    const found = await api.deskSignIn(token, 'jamb-maths-25', `${last} ${first}`.toLowerCase());
    expect(found.matches).toEqual([expect.objectContaining({ studentId, className: expect.stringContaining('SSS 3'), nurturaId: expect.any(String) })]);
    const attemptId = await api.deskStart(token, 'jamb-maths-25', studentId);
    const screen = await api.desk(token);
    expect(screen.phase).toBe('exam');
    await expect(api.deskSignIn(await deskToken(api, 11), 'JAMB-MATHS-25', `${first} ${last}`)).rejects.toThrow(/already started/);
    await expect(api.deskStart(await deskToken(api, 11), 'JAMB-MATHS-25', studentId)).rejects.toThrow(/cannot be restarted/);
    if (screen.phase === 'exam') {
      await expect(api.saveAnswer(token, screen.questions[0]!.id, 9)).rejects.toThrow(/doesn’t fit/);
      await api.saveAnswer(token, screen.questions[0]!.id, 1);
    }
    expect((await api.examAuditLog('sit-002')).find((event) => event.attemptId === attemptId)).toMatchObject({ action: 'attempt.started', actor: 'candidate' });
  });

  it('slows down password guessing at a desk', async () => {
    const api = new DemoApi(0);
    const token = await deskToken(api, 15);
    for (let attempt = 0; attempt < 5; attempt++) await expect(api.deskSignIn(token, 'GUESS-00' + attempt, 'Some One')).rejects.toThrow(/couldn’t find you/);
    await expect(api.deskSignIn(token, 'JAMB-MATHS-25', 'Some One')).rejects.toThrow(/Too many tries/);
  });

  it('opens review only after the whole sitting closes, then frees the desk', async () => {
    const api = new DemoApi(0);
    const view = await api.sittingConsole('sit-002', 'stf-maths-ikeja');
    const firstToken = await deskToken(api, 1);
    const lateId = view.candidates.find((candidate) => !candidate.attempt)!.studentId;
    const lateToken = await deskToken(api, 10);
    const late = await api.deskStart(lateToken, 'JAMB-MATHS-25', lateId);
    await api.submitAttempt(firstToken);
    expect((await api.desk(firstToken)).phase).toBe('waiting'); // others still writing: no review yet
    await expect(api.saveAnswer(firstToken, 'q-ma-01', 1)).rejects.toThrow(/Time is up/);
    await expect(api.closeSitting('sit-002', 'stf-maths-ikeja')).rejects.toThrow(/still writing/);
    await api.extendAttempt(late, 30, 'Verified power cut at desk 10', 'stf-maths-ikeja');
    await api.advanceExamClock(40); // past the hard close: everyone is auto-submitted and review opens for all
    const review = await api.desk(firstToken);
    expect(review.phase).toBe('review');
    if (review.phase === 'review') expect(review.items[0]).toHaveProperty('explanation');
    const lateAttempt = (await api.sittingConsole('sit-002', 'stf-maths-ikeja')).candidates.find((candidate) => candidate.studentId === lateId)!.attempt!;
    expect(lateAttempt.deadlineAt).toBe(new Date(lagosEpochMs('10:40')).toISOString()); // extension never passes the hard close
    await api.advanceExamClock(20);
    expect((await api.desk(firstToken)).phase).toBe('sign_in'); // review expired: the desk is free for the next sitting
    const results = await api.sittingResults('sit-002');
    expect(results.rows.filter((row) => row.status === 'absent').length).toBeGreaterThan(0);
    expect((await api.parentExamResults('grd-chris')).length).toBe(0); // not released yet
    await api.releaseResults('sit-002', 'stf-principal-ikeja');
    expect((await api.announcements({ studentId: lateId })).some((announcement) => /results are out/.test(announcement.title))).toBe(true);
    const audit = (await api.examAuditLog('sit-002')).map((event) => event.action);
    expect(audit).toEqual(expect.arrayContaining(['attempt.started', 'attempt.extended', 'attempt.submitted', 'sitting.closed', 'results.released']));
  });

  it('runs a paper from approval to scheduling, marking, release and the CA column', async () => {
    const api = new DemoApi(0);
    // Approval: only approvers, and never the author of the paper.
    await expect(api.approvePaper('pap-bs-ca2', 'stf-cg-s2a')).rejects.toThrow(/head or the VP/);
    await api.approvePaper('pap-bs-ca2', 'stf-vpacad-ikeja');
    await expect(api.updateQuestion('q-bs-09', { kind: 'gap', subject: 'Basic Science', level: 'JSS 2', topic: 'Living things', stem: 'Changed ___', options: [], gapAnswers: [['x']], explanation: '' }, 'stf-cg-s2a')).rejects.toThrow(/can’t change/);
    // Scheduling: the exam officer may; a class teacher may not.
    const classList = (await api.students({ classGroupId: 'cg-j2a' })).map((student) => student.id);
    const sitting = { paperId: 'pap-bs-ca2', start: lagosTime('11:00'), entryMinutes: 10, password: 'bsci-ca2', candidateIds: classList };
    await expect(api.scheduleSitting(sitting, 'stf-cg-s2a')).rejects.toThrow(/exam officer/);
    await expect(api.scheduleSitting({ ...sitting, start: lagosTime('10:30'), password: 'JAMB-MATHS-25' }, 'stf-cg-j1a')).rejects.toThrow(/different one/);
    await expect(api.scheduleSitting({ ...sitting, start: lagosTime('09:00') }, 'stf-cg-j1a')).rejects.toThrow(/future/);
    const sittingId = await api.scheduleSitting(sitting, 'stf-cg-j1a');
    await api.advanceExamClock(56); // 11:01
    // Two candidates write: one answers everything, the other leaves the theory blank.
    const bank = await api.questionBank('stf-vpacad-ikeja', 'Basic Science');
    const key = (id: string) => bank.find((question) => question.id === id)!;
    const [first, second] = classList;
    for (const [deskNumber, studentId] of [[5, first!], [6, second!]] as const) {
      const token = await deskToken(api, deskNumber);
      await api.deskStart(token, 'BSCI-CA2', studentId);
      for (const id of ['q-bs-01', 'q-bs-03', 'q-bs-05', 'q-bs-07', 'q-bs-08']) await api.saveAnswer(token, id, key(id).answer!);
      await api.saveAnswer(token, 'q-bs-09', ['Photosynthesis.']);
      await api.saveAnswer(token, 'q-bs-10', ['N', 'Watt']);
      await api.saveAnswer(token, 'q-bs-11', studentId === first ? 'Respiration releases energy from food in cells...' : '');
      await api.submitAttempt(token);
    }
    await api.advanceExamClock(60); // past the hard close (11:40) and the 10-minute review
    let results = await api.sittingResults(sittingId);
    expect(results.markingComplete).toBe(false);
    await expect(api.releaseResults(sittingId, 'stf-vpacad-ikeja')).rejects.toThrow(/not marked/);
    await expect(api.sendSittingToResults(sittingId, 'stf-cg-s2a')).rejects.toThrow(/not marked/);
    // Marking: the subject teacher marks; another teacher can't; blank answers aren't listed.
    await expect(api.markingSheet(sittingId, 'stf-french-ikeja')).rejects.toThrow(/author/);
    const sheet = await api.markingSheet(sittingId, 'stf-cg-s2a');
    expect(sheet.questions).toHaveLength(1);
    expect(sheet.questions[0]!.answers).toHaveLength(1);
    await expect(api.awardMark(sheet.questions[0]!.answers[0]!.attemptId, 'q-bs-11', 6, 'stf-cg-s2a')).rejects.toThrow(/between 0 and 5/);
    await api.awardMark(sheet.questions[0]!.answers[0]!.attemptId, 'q-bs-11', 3.5, 'stf-cg-s2a');
    results = await api.sittingResults(sittingId);
    expect(results.total).toBe(13);
    expect(results.rows.find((row) => row.studentId === first)!.score).toBe(11.5); // 5 objective + 3 gaps + 3.5 theory
    expect(results.rows.find((row) => row.studentId === second)!.columnNext).toBe(Math.round((8 / 13) * 20)); // 2nd CA is out of 20
    const sent = await api.sendSittingToResults(sittingId, 'stf-cg-s2a');
    expect(sent).toBe(2);
    expect((await api.scores('cg-j2a', 'Basic Science')).find((row) => row.studentId === first)!.ca2).toBe(Math.round((11.5 / 13) * 20));
    await api.releaseResults(sittingId, 'stf-vpacad-ikeja');
    await expect(api.awardMark(sheet.questions[0]!.answers[0]!.attemptId, 'q-bs-11', 5, 'stf-cg-s2a')).rejects.toThrow(/released/);
    expect((await api.studentExamResults(first!)).find((result) => result.title === 'Basic Science second CA test')).toMatchObject({ score: 11.5, total: 13 });
  });

  it('keeps answers in the bank to the people who need them', async () => {
    const api = new DemoApi(0);
    expect(await api.questionBank('stf-french-ikeja', 'Basic Science')).toHaveLength(0);
    expect((await api.questionBank('stf-cg-s2a', 'Basic Science')).length).toBeGreaterThan(0);
    expect((await api.questionBank('stf-vpacad-ikeja')).length).toBeGreaterThan((await api.questionBank('stf-cg-s2a')).length);
  });

  it('lets a head grant the exam officer duty', async () => {
    const api = new DemoApi(0);
    await expect(api.setStaffDuty('stf-maths-ikeja', 'exam_officer', true, 'stf-cg-s2a')).rejects.toThrow(/head or the proprietor/);
    await api.setStaffDuty('stf-maths-ikeja', 'exam_officer', true, 'stf-principal-ikeja');
    expect((await api.staff()).find((staffMember) => staffMember.id === 'stf-maths-ikeja')!.duties).toEqual(['exam_officer']);
    await expect(api.registerDevice('CBT room, desk 17', 'cmp-ikeja', 'stf-maths-ikeja')).resolves.toMatchObject({ token: expect.any(String) });
    await api.setStaffDuty('stf-maths-ikeja', 'exam_officer', false, 'stf-principal-ikeja');
    await expect(api.registerDevice('CBT room, desk 18', 'cmp-ikeja', 'stf-maths-ikeja')).rejects.toThrow(/exam officer/);
  });

  it('shows parents released scores and topics, never question content', async () => {
    const api = new DemoApi(0);
    const results = await api.parentExamResults('grd-chioma-eze');
    expect(results).toHaveLength(1);
    expect(results[0]!.topics.map((topic) => topic.topic).sort()).toEqual(['Energy', 'Living things', 'Matter']);
    expect(JSON.stringify(results)).not.toMatch(/chloroplast|stem|options/i);
  });

  it('checks new questions of every kind', async () => {
    const api = new DemoApi(0);
    const base = { kind: 'objective' as const, subject: 'Mathematics', level: 'SSS 3', topic: 'Algebra', stem: 'Solve $2x + 4 = 10$.', options: ['1', '2', '3', '4'], answer: 2, explanation: '' };
    await expect(api.addQuestion({ ...base, options: ['1', '1', '3', '4'] }, 'stf-maths-ikeja')).rejects.toThrow(/different/);
    await expect(api.addQuestion({ ...base, answer: 4 }, 'stf-maths-ikeja')).rejects.toThrow(/correct option/);
    await expect(api.addQuestion(base, 'stf-bursar')).rejects.toThrow(/teachers/);
    await expect(api.addQuestion({ ...base, image: 'data:image/svg+xml;base64,PHN2Zz4=' }, 'stf-maths-ikeja')).rejects.toThrow(/PNG/);
    await api.addQuestion({ ...base, options: ['1', '2', '3', '4', '5'], answer: 4 }, 'stf-maths-ikeja'); // A–E
    const gap = { ...base, kind: 'gap' as const, stem: 'A noun is the name of a person, ___, animal or thing.', options: [] };
    await expect(api.addQuestion({ ...gap, stem: 'No blanks here at all.' }, 'stf-maths-ikeja')).rejects.toThrow(/underscores/);
    await expect(api.addQuestion({ ...gap, gapAnswers: [] }, 'stf-maths-ikeja')).rejects.toThrow(/every blank/);
    await api.addQuestion({ ...gap, gapAnswers: [['place']] }, 'stf-maths-ikeja');
    const theory = { ...base, kind: 'theory' as const, stem: 'Define a noun.', options: [] };
    await expect(api.addQuestion({ ...theory, marks: 0 }, 'stf-maths-ikeja')).rejects.toThrow(/between 1 and 50/);
    await api.addQuestion({ ...theory, marks: 4, markingGuide: 'A naming word' }, 'stf-maths-ikeja');
  });
});

describe('subscription automation, transfers and passkeys (M16)', () => {
  it('moves from reminders to grace to restriction, never touching data access', () => {
    expect(stageOn('2027-01-11', false, '2026-11-25').stage).toBe('upcoming');
    expect(stageOn('2027-01-11', false, '2027-01-02').stage).toBe('due_soon');
    expect(stageOn('2027-01-11', false, '2027-01-15').stage).toBe('overdue');
    expect(stageOn('2027-01-11', false, '2027-01-25')).toMatchObject({ stage: 'restricted', restrictsOn: '2027-01-25' });
    expect(stageOn('2027-01-11', true, '2027-02-01').stage).toBe('paid');
    expect(remindersUpTo('2027-01-11', '2027-01-18').map((reminder) => reminder.on)).toEqual(['2026-12-28', '2027-01-04', '2027-01-08', '2027-01-10', '2027-01-12', '2027-01-18']);
    expect(ALWAYS_AVAILABLE).toEqual(expect.arrayContaining(['Exporting all data']));
  });

  it('pays an invoice, and allows auto-renew only with a saved card', async () => {
    const api = new DemoApi(0);
    await expect(api.setAutoRenew(true)).rejects.toThrow(/Save a card/);
    await expect(api.paySubscriptionInvoice('sinv-2026-2', 'card', true, 'stf-bursar')).rejects.toThrow(/proprietor/);
    const ref = await api.paySubscriptionInvoice('sinv-2026-2', 'card', true, 'stf-proprietor');
    expect(ref).toMatch(/^PAY-/);
    await expect(api.paySubscriptionInvoice('sinv-2026-2', 'card', true, 'stf-proprietor')).rejects.toThrow(/already paid/);
    await api.setAutoRenew(true);
    expect((await api.subscription()).autoRenew).toBe(true);
  });

  it('transfers records only after a parent agrees, and withholds unconsented portfolio items', async () => {
    const api = new DemoApi(0);
    const ifeoma = (await api.students({ classGroupId: 'cg-j2a' })).find((student) => student.lastName === 'Eze')!;
    await expect(api.requestTransfer(ifeoma.id, 'NOPE', { reportCards: true, attendance: true, development: true, portfolio: true }, 'stf-principal-ikeja')).rejects.toThrow(/directory/);
    await api.requestTransfer(ifeoma.id, 'GFA-ABJ', { reportCards: true, attendance: true, development: true, portfolio: true }, 'stf-principal-ikeja');
    const recordTransfer = (await api.transfers({ campusId: 'cmp-ikeja' })).find((candidate) => candidate.direction === 'outgoing')!;
    await expect(api.sendTransfer(recordTransfer.id, 'stf-principal-ikeja')).rejects.toThrow(/not agreed/);
    await expect(api.respondTransferConsent(recordTransfer.id, 'grd-folake-bello', true)).rejects.toThrow(/parent or guardian/);
    expect((await api.transferPackage(recordTransfer.id)).join(' ')).toMatch(/1 withheld/); // the spelling bee item has no agreement yet
    await api.respondTransferConsent(recordTransfer.id, 'grd-chioma-eze', true);
    await api.sendTransfer(recordTransfer.id, 'stf-principal-ikeja');
    expect((await api.student(ifeoma.id)).status).toBe('transferred_out');
  });

  it('turns an accepted incoming transfer into an admission ready to enrol', async () => {
    const api = new DemoApi(0);
    const appId = await api.acceptIncomingTransfer('trf-001', 'cmp-lekki', 'stf-principal-lekki');
    const app = (await api.applications('cmp-lekki')).find((admissionApplication) => admissionApplication.id === appId)!;
    expect(app).toMatchObject({ status: 'accepted', levelSought: 'Primary 5' });
    await expect(api.acceptIncomingTransfer('trf-001', 'cmp-lekki', 'stf-principal-lekki')).rejects.toThrow(/already/);
    await api.enrolApplicant(appId, 'cg-p5a', 'stf-principal-lekki');
  });

  it('manages passkeys per staff member', async () => {
    const api = new DemoApi(0);
    await api.addPasskey('stf-cg-n1a', 'School laptop');
    const [passkey] = await api.passkeys('stf-cg-n1a');
    await expect(api.removePasskey(passkey!.id, 'stf-cg-n1b')).rejects.toThrow(/not found/);
    await api.removePasskey(passkey!.id, 'stf-cg-n1a');
    expect(await api.passkeys('stf-cg-n1a')).toEqual([]);
  });
});

describe('Opportunity Network (M17)', () => {
  it('targets by area, level and age on the event date', () => {
    const opportunity = { geography: { scope: 'lga' as const, state: 'Lagos', lga: 'Ikeja' }, levels: ['JSS 3'], ageMin: 12, ageMax: 14, eventDate: '2027-01-16' } as Parameters<typeof eligibility>[0];
    expect(reaches(opportunity, { state: 'Lagos', lgas: ['Ikeja'] })).toBe(true);
    expect(reaches(opportunity, { state: 'Lagos', lgas: ['Eti-Osa'] })).toBe(false);
    expect(eligibility(opportunity, { dateOfBirth: '2012-06-01', level: 'JSS 3' }).ok).toBe(true);
    expect(eligibility(opportunity, { dateOfBirth: '2012-06-01', level: 'SSS 1' }).reason).toMatch(/For JSS 3/);
    expect(eligibility(opportunity, { dateOfBirth: '2016-01-01', level: 'JSS 3' }).reason).toMatch(/Age 11/);
  });

  it('hides out-of-area opportunities and shares only name, age, class and school', async () => {
    const api = new DemoApi(0);
    expect((await api.opportunities(null)).map((opportunity) => opportunity.id)).not.toContain('opp-005'); // Abuja only
    expect((await api.opportunities('cmp-lekki')).map((opportunity) => opportunity.id)).not.toContain('opp-003'); // Ikeja LGA only
    await expect(api.submitNomination('nom-001', 'stf-principal-lekki')).rejects.toThrow(/consent/);
    await api.respondNominationConsent('nom-001', 'grd-chioma-eze', true);
    const shared = await api.submitNomination('nom-001', 'stf-principal-lekki');
    expect(shared).toHaveLength(4);
    expect(shared.join(' ')).not.toMatch(/\+234|@/);
  });

  it('refuses ineligible or late nominations and records outcomes into the portfolio', async () => {
    const api = new DemoApi(0);
    const amara = (await api.students({ classGroupId: 'cg-n1a' })).find((student) => student.lastName === 'Eze')!;
    await expect(api.nominateForOpportunity('opp-001', amara.id, 'Loves science experiments', 'stf-cg-n1a')).rejects.toThrow(/Not eligible/);
    const jss2Student = (await api.students({ classGroupId: 'cg-j2a' }))[0]!;
    await expect(api.nominateForOpportunity('opp-000', jss2Student.id, 'Great speller indeed', 'stf-cg-j2a')).rejects.toThrow(/deadline/);
    await expect(api.recordOutcome('nom-002', 'winner', '', true, 'stf-principal-ikeja')).rejects.toThrow(/after the event/);
    await api.recordOutcome('nom-00b', 'participated', 'Took part in the zonal round.', true, 'stf-principal-ikeja');
    const nomination = (await api.nominations({ opportunityId: 'opp-000' })).find((candidate) => candidate.id === 'nom-00b')!;
    expect((await api.portfolio({ studentId: nomination.studentId })).some((portfolioItem) => portfolioItem.title.includes('Spelling Bee'))).toBe(true);
    await api.reportOpportunity('opp-002', 'Asks for registration fee to a personal account', 'stf-principal-ikeja');
    await expect(api.nominateForOpportunity('opp-002', jss2Student.id, 'Strong in mathematics', 'stf-cg-j1a')).rejects.toThrow(/not open/);
  });
});

describe('analytics and early warning (M18)', () => {
  it('applies transparent thresholds, and keeps finance out unless allowed', () => {
    const studentData = { attendance: 80, average: 40, previousAverage: 60, invoicedKobo: 100, outstandingKobo: 80 };
    const all = indicatorsFor(studentData, { includeFinance: true });
    expect(all.map((indicator) => indicator.key)).toEqual(['attendance', 'ca_low', 'ca_drop', 'fees']);
    expect(indicatorsFor(studentData, { includeFinance: false }).some((indicator) => indicator.finance)).toBe(false);
    expect(levelOf(all)).toBe('check_in');
    expect(levelOf(indicatorsFor({ ...studentData, attendance: 95, average: 70, previousAverage: 72 }, { includeFinance: true }))).toBeNull(); // fees alone never flag a child
    expect(levelOf(indicatorsFor({ ...studentData, average: 70, previousAverage: 72 }, { includeFinance: true }))).toBe('watch');
  });

  it('scopes teachers to their classes and never shows them fees', async () => {
    const api = new DemoApi(0);
    const analytics = await api.analytics({ campusId: 'cmp-lekki', classGroupIds: ['cg-n1a'], includeFinance: false });
    expect(analytics.classes.map((classGroup) => classGroup.id)).toEqual(['cg-n1a']);
    expect(analytics.classes[0]!.collected).toBeNull();
    expect(analytics.warnings.every((warning) => warning.indicators.every((indicator) => !indicator.finance))).toBe(true);
    const all = await api.analytics({ campusId: null, includeFinance: true });
    expect(all.campuses).toHaveLength(2);
    expect(all.trend.length).toBe(11);
    await expect(api.acknowledgeWarning('stu-001', 'ok', 'stf-principal-lekki')).rejects.toThrow(/agreed/);
  });
});

describe('school assistant (M19)', () => {
  it('understands supported questions and refuses harmful ones', () => {
    expect(parseQuestion('Who is absent today?').kind).toBe('absent_today');
    expect(parseQuestion('What is on my timetable tomorrow?')).toEqual({ kind: 'timetable', day: 'tomorrow' });
    expect(parseQuestion('Send a fee reminder to JSS 2A').kind).toBe('fee_reminder');
    expect(parseQuestion('Will Amara become a doctor?').kind).toBe('refuse');
    expect(parseQuestion('Rank the worst students').kind).toBe('refuse');
    expect(parseQuestion('Show me the answer key for the mock').kind).toBe('refuse');
    expect(findClassIn('how many pupils in jss2a', [{ id: 'x', displayName: 'JSS 2A – Wisdom' }, { id: 'y', displayName: 'JSS 2B' }])).toBe('x');
  });

  it('answers only within the asker’s permissions, and acts only after confirmation', async () => {
    const api = new DemoApi(0);
    const personas = await api.personas();
    const personaById = (id: string) => personas.find((persona) => persona.id === id)!;
    expect((await api.askAssistant(personaById('p-teacher'), 'How much is outstanding in fees?')).text).toMatch(/doesn’t have access/);
    const mine = await api.askAssistant(personaById('p-parent'), 'How much do I owe in fees?');
    expect(mine.lines).toHaveLength(3); // her three children only
    const draft = await api.askAssistant(personaById('p-proprietor'), 'Send a fee reminder to parents in JSS 2A');
    expect(draft.confirm).toBeTruthy();
    const before = (await api.announcements({ staffView: { campusId: null } })).length;
    await expect(api.confirmAssistantAction(draft.confirm!.actionId, 'p-parent', true)).rejects.toThrow(/expired/);
    await api.confirmAssistantAction(draft.confirm!.actionId, 'p-proprietor', true);
    expect((await api.announcements({ staffView: { campusId: null } })).length).toBe(before + 1);
    const log = await api.assistantAudit();
    expect(log.map((assistantAuditEntry) => assistantAuditEntry.outcome)).toEqual(expect.arrayContaining(['not_permitted', 'answered', 'awaiting_confirmation', 'confirmed']));
  });

  it('enforces a daily question budget', async () => {
    const api = new DemoApi(0);
    const parent = (await api.personas()).find((persona) => persona.id === 'p-parent')!;
    for (let index = 0; index < DAILY_BUDGET; index++) await api.askAssistant(parent, 'help');
    expect((await api.askAssistant(parent, 'help')).text).toMatch(/limit resets/);
  });
});

describe('library and inventory (M20)', () => {
  it('lends within limits and blocks borrowers with overdue books', async () => {
    const api = new DemoApi(0);
    const overdue = (await api.loans('cmp-ikeja')).find((loan) => loan.id === 'ln-002')!;
    await expect(api.issueBook('bk-004', overdue.borrower, 'stf-english-ikeja')).rejects.toThrow(/overdue/);
    await api.returnBook('ln-002');
    await api.issueBook('bk-004', overdue.borrower, 'stf-english-ikeja');
    await api.issueBook('bk-002', overdue.borrower, 'stf-english-ikeja');
    await expect(api.issueBook('bk-001', overdue.borrower, 'stf-english-ikeja')).rejects.toThrow(/up to 2/);
    const amara = (await api.students({ classGroupId: 'cg-n1a' }))[0]!;
    await expect(api.issueBook('bk-001', { kind: 'student', id: amara.id }, 'stf-english-ikeja')).rejects.toThrow(/own campus/);
    const lion = (await api.library('cmp-ikeja')).find((book) => book.id === 'bk-005')!;
    expect(lion.available).toBe(3); // the returned loan frees its copy
    await expect(api.addBook({ campusId: 'cmp-ikeja', title: 'X Book', author: 'Someone', isbn: '123', category: 'X', copies: 1 })).rejects.toThrow(/ISBN/);
  });

  it('never issues more stock than there is', async () => {
    const api = new DemoApi(0);
    await expect(api.moveStock('inv-005', 'out', 4, 'SSS 2A practical', 'stf-cg-s3a')).rejects.toThrow(/Only 3/);
    await api.moveStock('inv-005', 'in', 10, 'Supplier delivery', 'stf-principal-ikeja');
    await api.moveStock('inv-005', 'out', 4, 'SSS 2A practical', 'stf-cg-s3a');
    expect((await api.inventory('cmp-ikeja')).find((inventoryItem) => inventoryItem.id === 'inv-005')!.quantity).toBe(9);
  });
});

describe('transport (M21)', () => {
  it('assigns riders within capacity and campus, and logs trips once per leg', async () => {
    const api = new DemoApi(0);
    const [firstRoute] = await api.transport('cmp-lekki');
    const ifeoma = (await api.students({ classGroupId: 'cg-j2a' })).find((student) => student.lastName === 'Eze')!;
    await expect(api.assignRider(ifeoma.id, firstRoute!.id, 'Admiralty Way')).rejects.toThrow(/campus/);
    const rider = firstRoute!.riders[0]!;
    await api.assignRider(rider.studentId, firstRoute!.id, 'Abraham Adesanya roundabout'); // moving a stop is not a new seat
    await expect(api.recordTrip(firstRoute!.id, 'morning', [], 'stf-driver-lekki')).rejects.toThrow(/already recorded/);
    const riders = (await api.transport('cmp-lekki'))[0]!.riders;
    await expect(api.recordTrip(firstRoute!.id, 'afternoon', riders.map((routeRider) => ({ studentId: routeRider.studentId, status: 'boarded' as const })), 'stf-driver-lekki')).rejects.toThrow(/dropped off/);
    const told = await api.recordTrip(firstRoute!.id, 'afternoon', riders.map((routeRider) => ({ studentId: routeRider.studentId, status: 'dropped_off' as const })), 'stf-driver-lekki');
    expect(told).toBeGreaterThan(0);
    const mine = await api.childTransport('grd-chioma-eze');
    expect(mine.map((child) => child.today.length)).toEqual([2, 2]); // Amara and Obinna: morning and afternoon
  });
});

describe('cross-campus operations (M22)', () => {
  it('moves a student between campuses on the same record, ending campus-only arrangements', async () => {
    const api = new DemoApi(0);
    const obinna = (await api.students({ classGroupId: 'cg-p4b' })).find((student) => student.lastName === 'Eze')!;
    const ledgerBefore = await api.ledger(obinna.id);
    await expect(api.moveStudentCampus(obinna.id, 'cg-j1a', 'Family moved to Ikeja', 'stf-principal-lekki')).rejects.toThrow(/proprietor/);
    await expect(api.moveStudentCampus(obinna.id, 'cg-p5a', 'Family moved to Ikeja', 'stf-proprietor')).rejects.toThrow(/different campus/);
    await api.moveStudentCampus(obinna.id, 'cg-j1a', 'Family moved to Ikeja', 'stf-proprietor');
    const after = await api.student(obinna.id);
    expect(after).toMatchObject({ id: obinna.id, nurturaId: obinna.nurturaId, campusId: 'cmp-ikeja', classGroupId: 'cg-j1a' });
    expect(await api.ledger(obinna.id)).toEqual(ledgerBefore);
    expect((await api.childTransport('grd-chioma-eze')).map((child) => child.studentId)).not.toContain(obinna.id); // Lekki bus seat ended
    expect((await api.campusMoves())[0]!.reason).toBe('Family moved to Ikeja');
  });

  it('shares staff across campuses', async () => {
    const api = new DemoApi(0);
    await expect(api.setStaffCampuses('stf-cg-j1a', ['cmp-ikeja'])).rejects.toThrow(/home campus/);
    await api.setStaffCampuses('stf-cg-j1a', ['cmp-lekki']);
    expect((await api.campusOverview()).find((campus) => campus.id === 'cmp-lekki')!.staff).toBeGreaterThan(0);
  });
});

describe('local-network CBT (M23)', () => {
  it('runs locally only with an accurate clock and recent sync, and releases only after upload', async () => {
    expect(localReadiness({ clockOffsetMs: 3400, lastSyncAt: '2026-11-25T07:00:00+01:00' }, Date.parse('2026-11-25T10:00:00+01:00')).ok).toBe(false);
    expect(localReadiness({ clockOffsetMs: 100, lastSyncAt: '2026-11-23T07:00:00+01:00' }, Date.parse('2026-11-25T10:00:00+01:00')).reason).toMatch(/24 hours/);
    const api = new DemoApi(0);
    await expect(api.setSittingMode('sit-003', 'local', 'stf-principal-ikeja')).rejects.toThrow(/Clock/);
    await expect(api.setSittingMode('sit-002', 'local', 'stf-principal-ikeja')).rejects.toThrow(/opened/);
    await api.syncHallClock('hall-ikj');
    await api.setSittingMode('sit-003', 'local', 'stf-principal-ikeja');
    // Tomorrow's sitting runs on the hall server during an outage, with the same rules.
    await api.setHallInternet('hall-ikj', false);
    await api.advanceExamClock(23 * 60 + 2); // 09:07 tomorrow
    const [candidate] = (await api.sittingConsole('sit-003', 'stf-cg-s2a')).candidates;
    const token = (await api.examDevices('cmp-ikeja')).find((device) => device.id === 'dev-ikj-01')!.token;
    await api.deskStart(token, 'BSCI-2611', candidate!.studentId);
    expect((await api.desk(token)).phase).toBe('exam');
    await api.advanceExamClock(40); // past the hard close; review opens and closes on the same rules
    await api.advanceExamClock(15);
    expect((await api.desk(token)).phase).toBe('sign_in');
    await expect(api.releaseResults('sit-003', 'stf-principal-ikeja')).rejects.toThrow(/Sync/);
    await expect(api.syncHallServer('hall-ikj')).rejects.toThrow(/No internet/);
    await api.setHallInternet('hall-ikj', true);
    expect(await api.syncHallServer('hall-ikj')).toBe(1);
    await api.releaseResults('sit-003', 'stf-principal-ikeja');
  });
});

describe('accounting, bank matching, improvement and regional cells (M24)', () => {
  it('produces a balanced double-entry journal and safe CSV', async () => {
    const api = new DemoApi(0);
    const lines = await api.accountingJournal('2026-09-01', DEMO_TODAY);
    expect(lines.reduce((total, line) => total + line.debitKobo, 0)).toBe(lines.reduce((total, line) => total + line.creditKobo, 0));
    expect(new Set(lines.map((line) => line.account))).toContain('4000 Tuition income');
    expect(toCsv([['=HYPERLINK("x")', 'a,b', 5]])).toBe(`"'=HYPERLINK(""x"")","a,b",5`);
  });

  it('matches statement credits to evidence, and never confirms by itself', async () => {
    const api = new DemoApi(0);
    const sample = await api.sampleStatement();
    const { matches, errors } = await api.matchBankStatement(`${sample}\nnot a line`);
    expect(errors).toHaveLength(1);
    expect(matches.some((match) => match.line.narration.startsWith('POS'))).toBe(false); // money out ignored
    expect(matches.filter((match) => match.confidence === 'reference').length).toBeGreaterThan(0);
    expect(matches.filter((match) => match.confidence === 'amount_and_name').length).toBeGreaterThan(0);
    expect(matches.find((match) => match.line.narration.includes('UNKNOWN'))!.evidenceId).toBeNull();
    const evidence = await api.evidence({});
    expect(evidence.filter((paymentEvidence) => paymentEvidence.status === 'confirmed')).toHaveLength(0);
    expect(parseStatement('2026-11-20,"1,250.50",Fees').lines[0]!.amountKobo).toBe(125050);
  });

  it('tracks plan goals against live figures and shares benchmarks only by choice', async () => {
    const api = new DemoApi(0);
    const [plan] = await api.improvementPlans();
    expect(plan!.goals[0]!.current).toBeGreaterThan(80);
    await api.toggleAction(plan!.id, 'g2', 'a4');
    expect((await api.improvementPlans())[0]!.goals[1]!.actions.find((action) => action.id === 'a4')!.done).toBe(true);
    expect((await api.regionalCell()).medians).toBeNull();
    await expect(api.setCellOptIn(true, 'stf-principal-lekki')).rejects.toThrow(/proprietor/);
    await api.setCellOptIn(true, 'stf-proprietor');
    expect((await api.regionalCell()).medians).not.toBeNull();
  });
});

describe('opportunity variety', () => {
  it('offers both campuses more than academic events', async () => {
    const api = new DemoApi(0);
    for (const campus of ['cmp-lekki', 'cmp-ikeja']) {
      const categories = new Set((await api.opportunities(campus)).filter((opportunity) => opportunity.deadline >= DEMO_TODAY).map((opportunity) => opportunity.category));
      expect(categories.size, campus).toBeGreaterThanOrEqual(6);
      expect(categories).toContain('Sports');
      expect(categories).toContain('Spelling and writing');
    }
    expect((await api.opportunities('cmp-lekki')).map((opportunity) => opportunity.category)).toContain('Culinary'); // the children's cook-off
    // Nursery children have something too.
    const amara = (await api.students({ classGroupId: 'cg-n1a' })).find((student) => student.lastName === 'Eze')!;
    expect((await api.eligibleFor('opp-012', 'cmp-lekki')).map((eligible) => eligible.studentId)).toContain(amara.id);
  });
});
