import { describe, expect, it } from 'vitest';
import { DemoApi } from '../data/api';
import { createDemoState } from '../data/seed';
import { can, canSeeStudentFees, navFor } from './access';
import { statusForArrival, timesFor, validateTimes } from './attendance';
import { wasShared } from './development';
import { applicantRowsFromCsv, parseCsv, parseDob } from './admissions';
import { parseCardScan, pickupCardPayload, studentCardPayload } from './idcard';
import { byTerm, termToPay } from './money';
import type { LedgerEntry } from '../data/types';

// Tests for the proprietor-portal review changes (roles, observations, class teachers, attendance times, …).

const persona = (id: string) => createDemoState().personas.find((candidate) => candidate.id === id)!;

describe('school leadership roles', () => {
  it('gives the proprietor oversight but not day-to-day academic records', () => {
    const owner = persona('p-proprietor');
    expect(can(owner, 'timetable.edit')).toBe(false);
    expect(can(owner, 'observation.record_any')).toBe(false);
    expect(can(owner, 'opportunity.interest')).toBe(true);
  });

  it('treats the head mistress like a principal and keeps deputies below the heads', () => {
    for (const id of ['p-principal', 'p-head-mistress']) expect(can(persona(id), 'observation.withdraw')).toBe(true);
    for (const id of ['p-vp-academic', 'p-vp-admin', 'p-assistant-head-mistress', 'p-counsellor']) expect(can(persona(id), 'observation.withdraw')).toBe(false);
    expect(can(persona('p-vp-academic'), 'timetable.edit')).toBe(true);
    expect(can(persona('p-vp-admin'), 'admissions.manage')).toBe(true);
    expect(can(persona('p-vp-admin'), 'timetable.edit')).toBe(false);
  });

  it('shows every new role a working navigation', () => {
    for (const demoPersona of createDemoState().personas) expect(navFor(demoPersona.role).length).toBeGreaterThan(2);
  });

  it('lets the form teacher, but not a subject-only teacher, see a pupil’s fees', () => {
    const api = new DemoApi(0);
    const teacher = api.demoPersona('p-subject-teacher')!; // class teacher of JSS 1A, maths elsewhere
    expect(canSeeStudentFees(teacher, 'cg-j1a')).toBe(true);
    expect(canSeeStudentFees(teacher, 'cg-j2a')).toBe(false);
    expect(canSeeStudentFees(persona('p-bursar'), 'cg-j2a')).toBe(true);
  });
});

describe('observations: who may write, delete and withdraw', () => {
  const input = (studentId: string, visibility: 'staff' | 'parents' = 'staff') => ({ studentId, category: 'Leadership', context: 'Assembly', description: 'Led the class line calmly back from assembly without being asked.', nextStep: '', visibility });

  it('lets heads, deputies and counsellors observe on their own campus only; never the proprietor', async () => {
    const api = new DemoApi(0);
    const ikejaPupil = (await api.students({ classGroupId: 'cg-j2a' }))[0]!;
    const lekkiPupil = (await api.students({ classGroupId: 'cg-n1a' }))[0]!;
    await expect(api.addObservation(input(ikejaPupil.id), 'stf-proprietor')).rejects.toThrow();
    await api.addObservation(input(ikejaPupil.id), 'stf-counsellor-ikeja');
    await api.addObservation(input(ikejaPupil.id), 'stf-vpacad-ikeja');
    await expect(api.addObservation(input(lekkiPupil.id), 'stf-counsellor-ikeja')).rejects.toThrow();
    await api.addObservation(input(lekkiPupil.id), 'stf-headmistress-lekki');
  });

  it('deletes an observation parents never saw, but only withdraws one they did', async () => {
    const api = new DemoApi(0);
    const pupil = (await api.students({ classGroupId: 'cg-n1a' }))[0]!;
    await api.addObservation(input(pupil.id), 'stf-cg-n1a');
    await api.addObservation({ ...input(pupil.id, 'parents'), context: 'Shared one' }, 'stf-cg-n1a');
    const all = await api.observations({ studentId: pupil.id });
    const staffOnly = all.find((observation) => observation.context === 'Assembly')!;
    const shared = all.find((observation) => observation.context === 'Shared one')!;
    expect(wasShared(staffOnly)).toBe(false);
    expect(wasShared(shared)).toBe(true);

    await expect(api.deleteObservation(staffOnly.id, 'stf-asst-n1a')).rejects.toThrow(/author or the head/);
    await api.deleteObservation(staffOnly.id, 'stf-cg-n1a');
    await expect(api.deleteObservation(shared.id, 'stf-cg-n1a')).rejects.toThrow(/cannot be deleted/);
    await expect(api.withdrawObservation(shared.id, 'stf-cg-n1a', 'Wrong child')).rejects.toThrow(/principal or head mistress/);
    await expect(api.withdrawObservation(shared.id, 'stf-headmistress-lekki', '')).rejects.toThrow(/why/);
    await api.withdrawObservation(shared.id, 'stf-headmistress-lekki', 'Recorded against the wrong child');

    const after = await api.observations({ studentId: pupil.id });
    expect(after.some((observation) => observation.id === staffOnly.id)).toBe(false);
    expect(after.find((observation) => observation.id === shared.id)!.withdrawn?.reason).toMatch(/wrong child/);
    const guardianId = createDemoState().guardians.find((guardian) => guardian.studentIds.includes(pupil.id))!.id;
    expect((await api.observations({ guardianId })).some((observation) => observation.id === shared.id)).toBe(false);
    await expect(api.reviseObservation(shared.id, { description: 'A new long enough description here.', nextStep: '', visibility: 'staff' }, 'stf-cg-n1a')).rejects.toThrow(/withdrawn/);
  });

  it('counts an observation once shared as shared, even if later set back to staff only', () => {
    expect(wasShared({ visibility: 'staff', revisions: [{ at: '', by: '', description: '', nextStep: '', visibility: 'parents' }] })).toBe(true);
  });
});

describe('lead and assistant class teachers', () => {
  it('keeps one lead and lets assistants take the register', async () => {
    const api = new DemoApi(0);
    await api.setAssistantClassTeachers('cg-n1b', ['stf-asst-n1a'], 'stf-proprietor');
    const rows = (await api.teaching()).filter((teachingAssignment) => teachingAssignment.classGroupId === 'cg-n1b' && teachingAssignment.kind === 'class_teacher');
    const lead = (await api.classGroups()).find((classGroup) => classGroup.id === 'cg-n1b')!.classTeacherId;
    expect(rows.map((row) => row.staffId).sort()).toEqual([lead, 'stf-asst-n1a'].sort());
    await expect(api.setAssistantClassTeachers('cg-n1b', [lead], 'stf-proprietor')).rejects.toThrow(/lead/);
    await expect(api.setAssistantClassTeachers('cg-n1b', ['stf-maths-ikeja'], 'stf-proprietor')).rejects.toThrow(/campus/);
    await api.setAssistantClassTeachers('cg-n1b', [], 'stf-proprietor');
    expect((await api.teaching()).filter((teachingAssignment) => teachingAssignment.classGroupId === 'cg-n1b' && teachingAssignment.kind === 'class_teacher').map((teachingAssignment) => teachingAssignment.staffId)).toEqual([lead]);
  });
});

describe('attendance times', () => {
  const list = createDemoState().school.attendanceTimes;

  it('uses section times, then the campus default, then the school default', () => {
    expect(timesFor(list, 'cmp-lekki', 'Nursery')).toEqual({ rollCallAt: '08:00', lateAfter: '08:30' });
    expect(timesFor(list, 'cmp-lekki', 'Primary')).toEqual({ rollCallAt: '07:45', lateAfter: '08:00' });
    expect(timesFor([], 'cmp-x', 'Primary')).toEqual({ rollCallAt: '07:45', lateAfter: '08:00' });
  });

  it('marks late strictly after the late time', () => {
    expect(statusForArrival('08:00', '08:00')).toBe('present');
    expect(statusForArrival('08:01', '08:00')).toBe('late');
    expect(statusForArrival('07:59', '08:00')).toBe('present');
  });

  it('rejects malformed or inverted times, and only management may change them', async () => {
    expect(validateTimes({ rollCallAt: '8:00', lateAfter: '08:15' })).toMatch(/24-hour/);
    expect(validateTimes({ rollCallAt: '08:15', lateAfter: '08:00' })).toMatch(/before/);
    expect(validateTimes({ rollCallAt: '07:45', lateAfter: '08:00' })).toBeNull();
    const api = new DemoApi(0);
    await expect(api.updateAttendanceTimes(list, 'stf-principal-lekki')).rejects.toThrow(/management/);
    await expect(api.updateAttendanceTimes([...list, list[0]!], 'stf-proprietor')).rejects.toThrow(/only have one/);
  });
});

describe('invoice history by term', () => {
  const session = createDemoState().school.session;
  const line = (id: string, amountKobo: number, date: string, term?: string): LedgerEntry => ({ id, studentId: 's', date, kind: amountKobo > 0 ? 'invoice' : 'payment', description: id, amountKobo, term });

  it('groups by recorded term (falling back to the date), newest first, with per-term totals', () => {
    const terms = byTerm([
      line('a', 100_00, '2026-09-14', 'First Term 2026/2027'),
      line('b', -60_00, '2026-10-01', 'First Term 2026/2027'),
      line('c', 50_00, '2027-01-11'), // no term recorded: dated in Second Term
    ], session);
    expect(terms.map((term) => term.term)).toEqual(['Second Term 2026/2027', 'First Term 2026/2027']);
    expect(terms[1]).toMatchObject({ billedKobo: 100_00, creditedKobo: 60_00, balanceKobo: 40_00 });
  });

  it('puts a new payment toward the oldest term still owing', () => {
    const entries = [line('a', 100_00, '2026-09-14', 'First Term 2026/2027'), line('c', 50_00, '2027-01-11', 'Second Term 2026/2027')];
    expect(termToPay(entries, session, 'Second Term 2026/2027')).toBe('First Term 2026/2027');
    expect(termToPay([], session, 'Second Term 2026/2027')).toBe('Second Term 2026/2027');
  });

  it('records the term on payments the bursar confirms', async () => {
    const api = new DemoApi(0);
    const paymentEvidence = (await api.evidence({ status: 'submitted' }))[0]!;
    await api.confirmEvidence(paymentEvidence.id, 'stf-bursar');
    const paid = (await api.ledger(paymentEvidence.studentId)).find((ledgerEntry) => ledgerEntry.kind === 'payment' && ledgerEntry.amountKobo === -paymentEvidence.amountKobo && !ledgerEntry.id.startsWith('led-stu'))!;
    expect(paid.term).toBe('First Term 2026/2027');
  });
});

describe('ID and pickup cards', () => {
  it('reads card QR codes and typed student IDs, and rejects anything else', () => {
    expect(parseCardScan(studentCardPayload('BPS-7KQ2M9X'))).toEqual({ kind: 'student', nurturaId: 'BPS-7KQ2M9X' });
    expect(parseCardScan(' bps-7kq2m9x ')).toEqual({ kind: 'student', nurturaId: 'BPS-7KQ2M9X' });
    expect(parseCardScan(pickupCardPayload('grd-chioma-eze'))).toEqual({ kind: 'pickup', guardianId: 'grd-chioma-eze' });
    expect(parseCardScan('https://example.com')).toBeNull();
    expect(parseCardScan('BPS-1111111')).toBeNull(); // 1 is not in the ID alphabet
  });

  it('identifies a card holder, and names who a pickup card may collect', async () => {
    const api = new DemoApi(0);
    const amara = (await api.students({ searchText: 'Amara' }))[0]!;
    expect((await api.cardHolder({ kind: 'student', nurturaId: amara.nurturaId })).kind).toBe('student');
    const pickup = await api.cardHolder({ kind: 'pickup', guardianId: 'grd-chioma-eze' });
    expect(pickup.kind === 'pickup' && pickup.children.map((child) => child.firstName).sort()).toEqual(['Amara', 'Ifeoma', 'Obinna']);
    await expect(api.cardHolder({ kind: 'pickup', guardianId: 'grd-nobody' })).rejects.toThrow(/not recognised/);
  });
});

describe('bulk admissions upload', () => {
  const campuses = createDemoState().school.campuses;
  const header = 'first_name,middle_name,last_name,date_of_birth,sex,level,stream,campus,guardian_name,guardian_relationship,guardian_phone,guardian_email,previous_school,religion,denomination,notes';

  it('parses quoted CSV fields, CRLF and a byte-order mark', () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
  });

  it('accepts ISO and day/month/year dates and rejects impossible ones', () => {
    expect(parseDob('2021-03-14')).toBe('2021-03-14');
    expect(parseDob('14/03/2021')).toBe('2021-03-14');
    expect(parseDob('31/02/2021')).toBeNull();
    expect(parseDob('03-14-2021')).toBeNull();
  });

  it('marks each row ready or explains what is wrong', () => {
    const csv = [header,
      'Ada,Chiamaka,Obi,14/03/2021,F,nursery 1,,LEK,Ngozi Obi,Mother,0803 123 4567,,,Christianity,Catholic,',
      'Tunde,,Ade,2010-01-01,M,SSS 1,,IKJ,Bola Ade,Father,08031234567,,,,,',
      'Kemi,,Ola,2019-05-05,F,Primary 1,,,Femi Ola,,12345,,,Buddhism,,',
    ].join('\n');
    const { rows, problem } = applicantRowsFromCsv(csv, campuses, null);
    expect(problem).toBeNull();
    expect(rows[0]!.input?.child).toMatchObject({ middleName: 'Chiamaka', religion: 'Christianity', denomination: 'Catholic', dateOfBirth: '2021-03-14' });
    expect(rows[0]!.input?.campusId).toBe('cmp-lekki');
    expect(rows[1]!.errors.join()).toMatch(/stream/);
    expect(rows[2]!.errors.join()).toMatch(/campus/);
    expect(rows[2]!.errors.join()).toMatch(/phone/);
    expect(rows[2]!.errors.join()).toMatch(/Religion/);
    expect(applicantRowsFromCsv('first_name,last_name\nA,B', campuses, null).problem).toMatch(/Missing columns/);
  });

  it('imports valid rows, reports rejected ones, and keeps optional fields through to enrolment', async () => {
    const api = new DemoApi(0);
    const csv = [header,
      'Ada,Chiamaka,Obi,2021-03-14,F,Nursery 1,,LEK,Ngozi Obi,Mother,0803 123 4567,,,Islam,Sunni,',
      'Ada,Chiamaka,Obi,2021-03-14,F,Nursery 1,,LEK,Ngozi Obi,Mother,0803 123 4567,,,,,', // same child twice
    ].join('\n');
    const inputs = applicantRowsFromCsv(csv, campuses, null).rows.map((row) => row.input!);
    await expect(api.importApplications(inputs, 'stf-cg-n1a')).rejects.toThrow(/leadership/);
    await expect(api.importApplications([{ ...inputs[0]!, campusId: 'cmp-ikeja' }], 'stf-principal-lekki').then((results) => results[0])).resolves.toMatchObject({ ok: false, error: expect.stringMatching(/own campus/) });
    const importResults = await api.importApplications(inputs, 'stf-principal-lekki');
    expect(importResults[0]!.ok).toBe(true);
    expect(importResults[1]).toMatchObject({ ok: false, error: expect.stringMatching(/already an open application/) });

    const app = (await api.applications('cmp-lekki')).find((admissionApplication) => admissionApplication.child.firstName === 'Ada' && admissionApplication.child.lastName === 'Obi')!;
    await api.decideApplication(app.id, 'offered', '', 'stf-principal-lekki');
    await api.decideApplication(app.id, 'accepted', '', 'stf-principal-lekki');
    const studentId = await api.enrolApplicant(app.id, 'cg-n1a', 'stf-principal-lekki');
    expect(await api.student(studentId)).toMatchObject({ middleName: 'Chiamaka', religion: 'Islam', denomination: 'Sunni' });
  });
});

describe('timetable generation from school rules', () => {
  const rules = (over: Partial<import('./timetable').TimetableRules> = {}) => ({ maxPerDay: 2, weekly: {}, unavailable: {}, ...over });

  it('only lets heads and the academic deputy generate, and only for their own campus; never the proprietor', async () => {
    const api = new DemoApi(0);
    await expect(api.generateTimetable('cmp-ikeja', rules(), 'stf-proprietor', false)).rejects.toThrow(/edits the timetable/);
    await expect(api.generateTimetable('cmp-ikeja', rules(), 'stf-principal-lekki', false)).rejects.toThrow(/own campus/);
    await expect(api.generateTimetable('cmp-ikeja', rules(), 'stf-vpadmin-ikeja', false)).rejects.toThrow(/edits the timetable/);
    await api.generateTimetable('cmp-ikeja', rules(), 'stf-vpacad-ikeja', false);
  });

  it('previews without saving; applying replaces only that campus, with no clashes and within the daily limit', async () => {
    const api = new DemoApi(0);
    const before = await api.timetable({ classGroupId: 'cg-n1a' });
    const timetableRules = rules({ maxPerDay: 2, unavailable: { 'stf-maths-ikeja': [5] } });
    const preview = await api.generateTimetable('cmp-ikeja', timetableRules, 'stf-principal-ikeja', false);
    expect(preview.lessons).toBeGreaterThan(0);
    const state = createDemoState();
    const ikeja = state.classGroups.filter((classGroup) => classGroup.campusId === 'cmp-ikeja').map((classGroup) => classGroup.id);
    await api.generateTimetable('cmp-ikeja', timetableRules, 'stf-principal-ikeja', true);
    expect(await api.timetable({ classGroupId: 'cg-n1a' })).toEqual(before); // Lekki untouched
    const slots = (await Promise.all(ikeja.map((id) => api.timetable({ classGroupId: id })))).flat();
    const seen = new Set<string>();
    const joint = (await import('./timetable')).combinedClasses(state.classGroups);
    for (const slot of slots) {
      const slotKey = `${slot.classGroupId}|${slot.day}|${slot.period}`;
      expect(seen.has(slotKey)).toBe(false);
      seen.add(slotKey);
      const clash = slots.find((otherSlot) => otherSlot !== slot && otherSlot.staffId && otherSlot.staffId === slot.staffId && otherSlot.day === slot.day && otherSlot.period === slot.period && !(otherSlot.subject === slot.subject && joint(otherSlot.classGroupId, slot.classGroupId)));
      expect(clash).toBeUndefined();
    }
    for (const id of ikeja) for (const day of [1, 2, 3, 4, 5]) {
      const perSubject = new Map<string, number>();
      for (const slot of slots.filter((candidate) => candidate.classGroupId === id && candidate.day === day)) perSubject.set(slot.subject, (perSubject.get(slot.subject) ?? 0) + 1);
      expect(Math.max(0, ...perSubject.values())).toBeLessThanOrEqual(2);
    }
    expect(slots.some((slot) => slot.staffId === 'stf-maths-ikeja' && slot.day === 5)).toBe(false);
    expect(await api.timetableRules()).toEqual(timetableRules);
  });

  it('uses the school’s lessons a week and refuses rules that cannot fit', async () => {
    const { lessonsFor, validateRules } = await import('./timetable');
    const jss = { displayName: 'JSS 1A', section: 'Junior Secondary', subjects: ['Mathematics', 'English Language', 'Basic Science'] };
    expect(lessonsFor(jss, rules({ weekly: { 'Junior Secondary': { Mathematics: 7 } } })).Mathematics).toBe(7);
    expect(validateRules([jss], rules({ maxPerDay: 1, weekly: { 'Junior Secondary': { Mathematics: 7 } } }))).toMatch(/cannot fit/);
    expect(validateRules([jss], rules({ maxPerDay: 0 }))).toMatch(/between 1 and 4/);
    expect(validateRules([jss], rules({ weekly: { 'Junior Secondary': { Mathematics: 10, 'English Language': 10, 'Basic Science': 10 } } }))).toBeNull();
    const api = new DemoApi(0);
    await expect(api.generateTimetable('cmp-ikeja', rules({ weekly: { 'Junior Secondary': { Mathematics: 11 } } }), 'stf-principal-ikeja', false)).rejects.toThrow(/0 to 10/);
  });
});

describe('opportunities: interest → teachers → head → parent', () => {
  it('lets the proprietor or the head mark interest, but only the head shares it and approves', async () => {
    const api = new DemoApi(0);
    await expect(api.markInterest('opp-016', 'cmp-ikeja', 'stf-cg-j1a')).rejects.toThrow(/principal or head mistress/);
    await expect(api.markInterest('opp-016', 'cmp-ikeja', 'stf-principal-lekki')).rejects.toThrow(/another campus/);
    await api.markInterest('opp-016', 'cmp-ikeja', 'stf-proprietor');
    await expect(api.markInterest('opp-016', 'cmp-ikeja', 'stf-principal-ikeja')).rejects.toThrow(/already recorded/);
    await expect(api.markInterest('opp-003', 'cmp-lekki', 'stf-proprietor')).rejects.toThrow(/area/); // Ikeja LGA only

    const interest = (await api.opportunities('cmp-ikeja')).find((opportunity) => opportunity.id === 'opp-016')!.interests[0]!;
    await expect(api.shareInterest(interest.id, ['stf-cg-j1a'], '', 'stf-proprietor')).rejects.toThrow(/principal or head mistress/);
    await expect(api.shareInterest(interest.id, ['stf-cg-n1a'], '', 'stf-principal-ikeja')).rejects.toThrow(/not a teacher on this campus/);
    await api.shareInterest(interest.id, ['stf-cg-j1a'], 'Any chess players?', 'stf-principal-ikeja');

    const pupil = (await api.eligibleFor('opp-016', 'cmp-ikeja'))[0]!;
    // A teacher it was not shared with cannot suggest; the head cannot skip the teachers either.
    await expect(api.nominateForOpportunity('opp-016', pupil.studentId, 'Plays chess at lunch every day', 'stf-cg-j2a')).rejects.toThrow(/shared this opportunity/);
    await expect(api.nominateForOpportunity('opp-016', pupil.studentId, 'Plays chess at lunch every day', 'stf-principal-ikeja')).rejects.toThrow(/shared this opportunity/);
    await api.addInterestNote(interest.id, 'I will ask the chess club.', 'stf-cg-j1a');
    await expect(api.addInterestNote(interest.id, 'Hello', 'stf-cg-j2a')).rejects.toThrow(/discussion/);
    await api.nominateForOpportunity('opp-016', pupil.studentId, 'Plays chess at lunch every day', 'stf-cg-j1a');

    const suggestion = (await api.nominations({ opportunityId: 'opp-016' }))[0]!;
    expect(suggestion.status).toBe('suggested');
    const guardianId = createDemoState().guardians.find((guardian) => guardian.studentIds.includes(pupil.studentId))!.id;
    expect(await api.nominations({ guardianId })).not.toContainEqual(expect.objectContaining({ id: suggestion.id })); // parent not told yet
    await expect(api.decideSuggestion(suggestion.id, true, '', 'stf-cg-j1a')).rejects.toThrow(/principal or head mistress/);
    await api.decideSuggestion(suggestion.id, true, '', 'stf-principal-ikeja');
    expect((await api.nominations({ guardianId })).find((nomination) => nomination.id === suggestion.id)?.status).toBe('awaiting_consent');
    await expect(api.withdrawInterest(interest.id, 'stf-principal-ikeja')).rejects.toThrow(/already suggested or nominated/);
  });

  it('needs a reason to turn down a suggestion, and keeps declined ones from parents', async () => {
    const api = new DemoApi(0);
    await expect(api.decideSuggestion('nom-003', false, '', 'stf-principal-ikeja')).rejects.toThrow(/reason/);
    await api.decideSuggestion('nom-003', false, 'We are sending SSS 2 this year.', 'stf-principal-ikeja');
    const nomination = (await api.nominations({ opportunityId: 'opp-013' })).find((candidate) => candidate.id === 'nom-003')!;
    expect(nomination).toMatchObject({ status: 'declined', decidedBy: 'stf-principal-ikeja' });
    const guardianId = createDemoState().guardians.find((guardian) => guardian.studentIds.includes(nomination.studentId))!.id;
    expect((await api.nominations({ guardianId })).some((candidate) => candidate.id === 'nom-003')).toBe(false);
  });
});

describe('analytics question builder', async () => {
  const { ranked, runQuestion } = await import('./query');
  const makeQuestion = (over: Partial<import('./query').AnalyticsQuestion> = {}) => ({ kind: 'top' as const, measure: 'subject:Mathematics' as const, classGroupId: 'all', limit: 2, threshold: 50, ...over });
  const row = (studentId: string, subject: string, ca1: number | null, ca2: number | null, exam: number | null) => ({ studentId, classGroupId: 'c', subject, ca1, ca2, exam, updatedBy: null, updatedAt: null });
  const data = {
    students: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase(), classGroupId: 'c' })),
    classes: [{ id: 'c', name: 'JSS 1A' }],
    scores: [row('a', 'Mathematics', 20, 20, 50), row('b', 'Mathematics', 15, 15, null), row('c', 'Mathematics', 15, 15, null), row('d', 'Mathematics', null, null, null), row('a', 'English Language', 10, 10, null)],
    components: [{ key: 'ca1' as const, max: 20 }, { key: 'ca2' as const, max: 20 }, { key: 'exam' as const, max: 60 }],
    attendance: [],
  };

  it('ranks ties equally (1, 2, 2, 4)', () => {
    expect(ranked([5, 3, 3, 1], (value) => value, 'desc').map((rankedRow) => rankedRow.rank)).toEqual([1, 2, 2, 4]);
  });

  it('answers "top N in a subject", keeping a tie at the cut-off and leaving out students with no score', () => {
    const queryResult = runQuestion(makeQuestion({ limit: 2 }), data, () => 'JSS 1A');
    expect(queryResult.sentence).toBe('Top 2 students by Mathematics, all my classes');
    expect(queryResult.rows.map((resultRow) => resultRow.cells.slice(0, 2))).toEqual([['1', 'A'], ['2', 'B'], ['2', 'C']]);
    expect(queryResult.note).toMatch(/tie/);
    expect(queryResult.note).toMatch(/1 student has no scores/);
  });

  it('lists students below a mark and who is missing CA scores', () => {
    // B and C have 30 of 40 CA marks so far: 75%, not 30% of the full 100.
    const below = runQuestion(makeQuestion({ kind: 'below', threshold: 80 }), data, () => 'JSS 1A');
    expect(below.rows.map((resultRow) => resultRow.cells)).toEqual([['B', 'JSS 1A', '75%'], ['C', 'JSS 1A', '75%']]);
    expect(below.note).toMatch(/entered so far/);
    expect(runQuestion(makeQuestion({ kind: 'not_scored' }), data, () => '').rows.map((resultRow) => resultRow.cells[0])).toEqual(['D']);
  });

  it('keeps teachers to their own classes and fee questions to finance', async () => {
    const api = new DemoApi(0);
    const top = await api.askQuestion(makeQuestion({ classGroupId: 'cg-j1a', limit: 5 }), 'stf-cg-j1a', null);
    expect(top.rows.length).toBeGreaterThan(0);
    await expect(api.askQuestion(makeQuestion({ classGroupId: 'cg-n1a' }), 'stf-cg-j1a', null)).rejects.toThrow(/classes you teach/);
    await expect(api.askQuestion(makeQuestion({ kind: 'fees_owing', classGroupId: 'all' }), 'stf-principal-ikeja', null)).rejects.toThrow(/finance/);
    const fees = await api.askQuestion(makeQuestion({ kind: 'fees_owing', classGroupId: 'all', limit: 3 }), 'stf-proprietor', 'cmp-ikeja');
    expect(fees.columns).toContain('Outstanding');
    await expect(api.askQuestion(makeQuestion(), 'stf-counsellor-ikeja', null)).rejects.toThrow(/staff/);
    await expect(api.askQuestion(makeQuestion({ measure: 'subject:Phonics', classGroupId: 'cg-j1a' }), 'stf-cg-j1a', null)).rejects.toThrow(/takes that subject/);
  });
});

describe('guide', async () => {
  const { TOPICS } = await import('../pages/Guide');
  const { NAV } = await import('./access');
  it('links only to pages that exist, and has topics for every role', () => {
    for (const topic of TOPICS) if (topic.link) expect(NAV.map((navItem) => navItem.to)).toContain(topic.link.to);
    for (const demoPersona of createDemoState().personas) expect(TOPICS.some((topic) => topic.roles.includes(demoPersona.role))).toBe(true);
  });
});
