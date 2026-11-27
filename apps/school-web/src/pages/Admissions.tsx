import { Link } from '@tanstack/react-router';
import { Download, Upload, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '../components/DatePicker';
import { SortHeader, useSort } from '../components/sorting';
import { Badge, Button, Card, EmptyState, ErrorNote, Field, InfoTip, Input, Loading, Modal, PageHeader, Select, Stat, Table, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useApplications, useClassGroups, useCreateApplication, useImportApplications, useDecideApplication, useEnrolApplicant, useGuardianNameByPhone, useRecordAssessment, useScheduleAssessment } from '../data/queries';
import type { AdmissionApplication, ApplicationStatus, Guardian, Persona, SeniorStream } from '../data/types';
import { applicantRowsFromCsv, type ApplicantRow, applicantTemplate, canMove, isOpen, RELIGIONS, STATUS_LABEL, typicalAge } from '../domain/admissions';
import { can } from '../domain/access';
import { isSchoolDay, LEVEL_LADDER } from '../domain/calendar';
import { SENIOR_STREAMS, sectionOfLevel } from '../domain/curriculum';
import { addDays, ageOn, DEMO_TODAY, formatDate, nextSchoolDays } from '../domain/dates';
import { usePersona, useSession } from '../session';

const TONE: Record<ApplicationStatus, Tone> = { applied: 'info', assessment: 'brand', offered: 'warn', accepted: 'ok', enrolled: 'ok', declined: 'neutral', withdrawn: 'neutral' };
/** Pipeline order, for sorting by status. */
const STATUS_ORDER = Object.keys(TONE) as ApplicationStatus[];
const NEXT_STEP: Partial<Record<ApplicationStatus, string>> = { applied: 'Book an assessment or offer a place', assessment: 'Record the result, then decide', offered: 'Waiting for the family to accept', accepted: 'Enrol into a class' };
type Filter = 'open' | 'all' | 'enrolled' | 'closed';

/** Age on 1 September of the current session, which is how schools place children. */
const placementAge = (dateOfBirth: string) => ageOn(dateOfBirth, '2026-09-01');

export function AdmissionsPage() {
  const persona = usePersona();
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const apps = useApplications(scope);
  const lookups = useLookups();
  const [filter, setFilter] = useState<Filter>('open');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [uploading, setUploading] = useState(false);
  const list = apps.data ?? [];
  // Applications arrive newest first; that stays the default until a column is clicked.
  const { sorted: shown, header } = useSort(list.filter((application) => (filter === 'all' ? true : filter === 'open' ? isOpen(application.status) : filter === 'enrolled' ? application.status === 'enrolled' : application.status === 'declined' || application.status === 'withdrawn')), {
    applied: (application) => application.createdAt,
    child: (application) => `${application.child.firstName} ${application.child.lastName}`,
    level: { value: (application) => { const ladderIndex = LEVEL_LADDER.indexOf(application.levelSought as (typeof LEVEL_LADDER)[number]); return ladderIndex < 0 ? null : ladderIndex; }, firstDirection: 'asc' },
    parent: (application) => application.guardian.fullName,
    status: { value: (application) => STATUS_ORDER.indexOf(application.status), firstDirection: 'asc' },
  }, { key: 'applied', direction: 'desc' });
  if (!can(persona, 'admissions.manage')) return <ErrorNote error={new Error('Only school leadership manages admissions.')} />;
  if (apps.isLoading || !lookups.ready) return <Loading />;

  const count = (applicationStatus: ApplicationStatus) => list.filter((application) => application.status === applicationStatus).length;
  const current = list.find((application) => application.id === openId);

  return (
    <>
      <PageHeader title="Admissions" subtitle="From application to enrolment. Enrolling creates the student record, links the parent and raises this term’s fees." actions={<><Button variant="secondary" onClick={() => setUploading(true)}><Upload className="size-4" aria-hidden /> Bulk upload</Button><Button onClick={() => setAdding(true)}><UserPlus className="size-4" aria-hidden /> New application</Button></>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="New applications" value={count('applied')} />
        <Stat label="Assessment" value={count('assessment')} hint="Booked or awaiting a decision" />
        <Stat label="Offers out" value={count('offered')} tone={count('offered') ? 'warn' : undefined} />
        <Stat label="Ready to enrol" value={count('accepted')} tone={count('accepted') ? 'ok' : undefined} />
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="font-semibold">Applications</h2>
          <div className="w-48"><Select label="Show" size="sm" value={filter} onValueChange={(value) => setFilter(value as Filter)} options={[{ value: 'open', label: 'In progress' }, { value: 'enrolled', label: 'Enrolled' }, { value: 'closed', label: 'Not offered or withdrawn' }, { value: 'all', label: 'All' }]} /></div>
        </div>
        {shown.length === 0 ? <EmptyState title="No applications here" /> : (
          <Table>
            <thead>
              <tr>
                <SortHeader {...header('child')}>Child</SortHeader>
                <SortHeader {...header('level')}>For</SortHeader>
                <SortHeader {...header('parent')} className="hidden lg:table-cell">Parent</SortHeader>
                <SortHeader {...header('status')}>Status</SortHeader>
                <th className="hidden md:table-cell"><span className="inline-flex items-center gap-1">Next step <InfoTip label="About Next step">What the school does next to move the application on, based on its status. When an assessment is booked but has no result yet, its date and time show here.</InfoTip></span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((application) => (
                <tr key={application.id} className="cursor-pointer hover:bg-canvas" onClick={() => setOpenId(application.id)}>
                  <td>
                    <button className="text-left font-medium hover:text-brand-700" onClick={() => setOpenId(application.id)}>{application.child.firstName} {application.child.lastName}</button>
                    <span className="block font-mono text-xs text-muted">{application.reference}</span>
                  </td>
                  <td>{application.levelSought}{application.stream ? ` · ${application.stream}` : ''}<span className="block text-xs text-muted">{lookups.campusName(application.campusId)}</span></td>
                  <td className="hidden lg:table-cell">{application.guardian.fullName}<span className="block text-xs text-muted">{application.guardian.phone}</span></td>
                  <td><Badge tone={TONE[application.status]}>{STATUS_LABEL[application.status]}</Badge></td>
                  <td className="hidden text-sm text-muted md:table-cell">{application.status === 'assessment' && application.assessment && application.assessment.score == null ? `Assessment ${formatDate(application.assessment.date, { day: 'numeric', month: 'short' })}, ${application.assessment.time}` : NEXT_STEP[application.status] ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {current && <ApplicationModal application={current} persona={persona} onClose={() => setOpenId(null)} />}
      {uploading && <BulkUploadModal persona={persona} defaultCampus={scope} onClose={() => setUploading(false)} />}
      {adding && <NewApplicationModal persona={persona} defaultCampus={scope ?? lookups.school!.campuses[0]!.id} onClose={() => setAdding(false)} onCreated={(id) => { setAdding(false); setOpenId(id); }} />}
    </>
  );
}

function ApplicationModal({ application: admissionApplication, persona, onClose }: { application: AdmissionApplication; persona: Persona; onClose: () => void }) {
  const lookups = useLookups();
  const actorId = persona.staffId ?? persona.id;
  const age = placementAge(admissionApplication.child.dateOfBirth);
  const usual = typicalAge(admissionApplication.levelSought);
  return (
    <Modal open size="lg" title={`${[admissionApplication.child.firstName, admissionApplication.child.middleName, admissionApplication.child.lastName].filter(Boolean).join(' ')} · ${admissionApplication.reference}`} onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="flex flex-wrap items-center gap-2"><Badge tone={TONE[admissionApplication.status]}>{STATUS_LABEL[admissionApplication.status]}</Badge><span className="text-sm text-muted">Applied {formatDate(admissionApplication.createdAt)}</span></div>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <div><dt className="text-muted">Applying for</dt><dd className="font-medium">{admissionApplication.levelSought}{admissionApplication.stream ? ` (${admissionApplication.stream})` : ''} · {lookups.campusName(admissionApplication.campusId)}</dd></div>
        <div>
          <dt className="text-muted">Date of birth</dt>
          <dd className="font-medium">{formatDate(admissionApplication.child.dateOfBirth)} · {admissionApplication.child.sex === 'F' ? 'Girl' : 'Boy'}</dd>
          <dd className="text-xs text-muted">Age {age} on 1 September{usual !== null && Math.abs(age - usual) > 1 ? ` · usual age for ${admissionApplication.levelSought} is ${usual}` : ''}</dd>
        </div>
        <div><dt className="text-muted">Parent or guardian</dt><dd className="font-medium">{admissionApplication.guardian.fullName} ({admissionApplication.guardian.relationship})</dd><dd className="text-xs text-muted">{admissionApplication.guardian.phone}{admissionApplication.guardian.email ? ` · ${admissionApplication.guardian.email}` : ''}</dd></div>
        <div><dt className="text-muted">Previous school</dt><dd>{admissionApplication.previousSchool ?? '—'}</dd></div>
        {(admissionApplication.child.religion || admissionApplication.child.denomination) && <div><dt className="text-muted">Religion</dt><dd>{[admissionApplication.child.religion, admissionApplication.child.denomination].filter(Boolean).join(' · ')}</dd></div>}
        {admissionApplication.notes && <div className="sm:col-span-2"><dt className="text-muted">Notes</dt><dd>{admissionApplication.notes}</dd></div>}
        {admissionApplication.assessment && (
          <div className="sm:col-span-2">
            <dt className="text-muted">Assessment</dt>
            <dd>{formatDate(admissionApplication.assessment.date, { weekday: 'short', day: 'numeric', month: 'short' })}, {admissionApplication.assessment.time}{admissionApplication.assessment.score != null ? ` · score ${admissionApplication.assessment.score}/100` : ''}{admissionApplication.assessment.remark ? ` · ${admissionApplication.assessment.remark}` : ''}</dd>
          </div>
        )}
        {admissionApplication.decisionNote && <div className="sm:col-span-2"><dt className="text-muted">Reason</dt><dd>{admissionApplication.decisionNote}</dd></div>}
      </dl>
      <Actions application={admissionApplication} actorId={actorId} />
      <div>
        <h3 className="mb-2 text-sm font-semibold">History</h3>
        <ol className="space-y-1.5 border-l border-line pl-4 text-sm">
          {admissionApplication.history.map((historyEntry, index) => (
            <li key={index}><span className="font-medium">{STATUS_LABEL[historyEntry.status]}</span> <span className="text-muted">· {formatDate(historyEntry.at, { day: 'numeric', month: 'short' })} · {lookups.staffName(historyEntry.by)}</span>{historyEntry.note && <span className="block text-muted">{historyEntry.note}</span>}</li>
          ))}
        </ol>
      </div>
    </Modal>
  );
}

function Actions({ application: admissionApplication, actorId }: { application: AdmissionApplication; actorId: string }) {
  const lookups = useLookups();
  const session = lookups.school!.session;
  const schedule = useScheduleAssessment();
  const record = useRecordAssessment();
  const decide = useDecideApplication();
  const enrol = useEnrolApplicant();
  const classes = useClassGroups(admissionApplication.campusId);
  const sibling = useGuardianNameByPhone(admissionApplication.status === 'accepted' ? admissionApplication.guardian.phone : '').data;
  const first = nextSchoolDays(DEMO_TODAY, 1)[0]!;
  const [when, setWhen] = useState({ date: first, time: '09:00' });
  const [score, setScore] = useState('');
  const [remark, setRemark] = useState('');
  const [closing, setClosing] = useState<null | 'declined' | 'withdrawn'>(null);
  const [note, setNote] = useState('');
  const [classId, setClassId] = useState('');
  const error = schedule.error ?? record.error ?? decide.error ?? enrol.error;

  if (admissionApplication.status === 'enrolled') {
    return admissionApplication.enrolledStudentId ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">Enrolled. <Link to="/students/$studentId" params={{ studentId: admissionApplication.enrolledStudentId }} className="font-medium underline">Open the student record</Link>.</p> : null;
  }
  if (!isOpen(admissionApplication.status)) return null;

  if (closing) {
    return (
      <div className="space-y-2 rounded-xl border border-line p-4">
        <Field label={closing === 'declined' ? 'Why is a place not being offered?' : 'Why is the application withdrawn?'} hint="Kept on the record; the family may ask.">{(id) => <Textarea id={id} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
        <div className="flex gap-2">
          <Button variant="danger" busy={decide.isPending} onClick={() => decide.mutate({ id: admissionApplication.id, decision: closing, note, actorId }, { onSuccess: () => setClosing(null) })}>{closing === 'declined' ? 'Do not offer a place' : 'Withdraw application'}</Button>
          <Button variant="ghost" onClick={() => setClosing(null)}>Back</Button>
        </div>
        <ErrorNote error={decide.error} />
      </div>
    );
  }

  const matching = (classes.data ?? []).filter((classGroup) => classGroup.level === admissionApplication.levelSought && (!admissionApplication.stream || classGroup.stream === admissionApplication.stream));
  const chosen = matching.find((classGroup) => classGroup.id === classId) ?? matching[0];
  const awaitingResult = admissionApplication.status === 'assessment' && admissionApplication.assessment && admissionApplication.assessment.score == null;

  return (
    <div className="space-y-4 rounded-xl border border-line bg-canvas/50 p-4">
      <h3 className="text-sm font-semibold">Next step</h3>
      {admissionApplication.status === 'applied' && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[12rem] flex-1"><DatePicker label="Assessment date" value={when.date} onChange={(value) => setWhen((previous) => ({ ...previous, date: value }))} min={first} isDisabled={(isoDate) => !isSchoolDay(session, isoDate)} disabledHint="School days only" /></div>
          <div className="w-28"><Select label="Time" value={when.time} onValueChange={(value) => setWhen((previous) => ({ ...previous, time: value }))} options={['08:30', '09:00', '10:00', '11:00', '12:00', '14:00'].map((time) => ({ value: time, label: time }))} /></div>
          <Button variant="secondary" busy={schedule.isPending} onClick={() => schedule.mutate({ id: admissionApplication.id, when, actorId })}>Book assessment</Button>
        </div>
      )}
      {awaitingResult && (
        admissionApplication.assessment!.date > DEMO_TODAY ? <p className="text-sm text-muted">Assessment booked for {formatDate(admissionApplication.assessment!.date, { weekday: 'long', day: 'numeric', month: 'long' })} at {admissionApplication.assessment!.time}. Record the result afterwards.</p> : (
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-28"><Field label="Score /100">{(id) => <Input id={id} inputMode="numeric" value={score} onChange={(event) => setScore(event.target.value)} />}</Field></div>
            <div className="min-w-[12rem] flex-1"><Field label="Remark">{(id) => <Input id={id} value={remark} onChange={(event) => setRemark(event.target.value)} />}</Field></div>
            <Button variant="secondary" busy={record.isPending} onClick={() => record.mutate({ id: admissionApplication.id, score: Number(score), remark })}>Save result</Button>
          </div>
        )
      )}
      {admissionApplication.status === 'accepted' && (
        matching.length === 0 ? <p className="text-sm text-amber-800">There is no {admissionApplication.levelSought}{admissionApplication.stream ? ` ${admissionApplication.stream}` : ''} class on this campus yet. Add one in School settings → Classes.</p> : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[14rem] flex-1"><Field label="Class">{(id) => <Select id={id} value={chosen!.id} onValueChange={setClassId} options={matching.map((classGroup) => ({ value: classGroup.id, label: classGroup.displayName }))} />}</Field></div>
              <Button busy={enrol.isPending} onClick={() => enrol.mutate({ id: admissionApplication.id, classGroupId: chosen!.id, actorId })}>Enrol</Button>
            </div>
            <p className="text-xs text-muted">
              {sibling ? `${sibling} is already a parent at the school (same phone number). The child will be added to their account.` : `A parent record will be created for ${admissionApplication.guardian.fullName}.`} This term’s tuition, books and development levy are invoiced on enrolment.
            </p>
          </div>
        )
      )}
      <div className="flex flex-wrap gap-2">
        {canMove(admissionApplication.status, 'offered') && !awaitingResult && <Button busy={decide.isPending} onClick={() => decide.mutate({ id: admissionApplication.id, decision: 'offered', note: '', actorId })}>Offer a place</Button>}
        {admissionApplication.status === 'offered' && <Button busy={decide.isPending} onClick={() => decide.mutate({ id: admissionApplication.id, decision: 'accepted', note: 'Family accepted the offer.', actorId })}>Family accepted</Button>}
        {canMove(admissionApplication.status, 'declined') && <Button variant="ghost" onClick={() => { setNote(''); setClosing('declined'); }}>Do not offer…</Button>}
        <Button variant="ghost" onClick={() => { setNote(''); setClosing('withdrawn'); }}>{admissionApplication.status === 'offered' ? 'Family declined…' : 'Withdraw…'}</Button>
      </div>
      <ErrorNote error={error} />
    </div>
  );
}

function NewApplicationModal({ persona, defaultCampus, onClose, onCreated }: { persona: Persona; defaultCampus: string; onClose: () => void; onCreated: (id: string) => void }) {
  const lookups = useLookups();
  const create = useCreateApplication();
  const [form, setForm] = useState({
    campusId: defaultCampus, levelSought: 'Nursery 1', stream: 'Science' as SeniorStream, firstName: '', middleName: '', lastName: '', dateOfBirth: '2022-01-01', sex: 'F' as 'F' | 'M', religion: 'none', denomination: '',
    guardianName: '', relationship: 'Mother' as Guardian['relationship'], phone: '', email: '', previousSchool: '', notes: '',
  });
  const set = <FieldName extends keyof typeof form>(field: FieldName, value: (typeof form)[FieldName]) => setForm((previous) => ({ ...previous, [field]: value }));
  const senior = sectionOfLevel(form.levelSought) === 'Senior Secondary';
  const age = placementAge(form.dateOfBirth);
  const usual = typicalAge(form.levelSought);
  return (
    <Modal
      open
      size="lg"
      title="New application"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            busy={create.isPending}
            onClick={() =>
              create.mutate(
                {
                  input: {
                    campusId: form.campusId, levelSought: form.levelSought, stream: senior ? form.stream : undefined,
                    child: { firstName: form.firstName, middleName: form.middleName || undefined, lastName: form.lastName, dateOfBirth: form.dateOfBirth, sex: form.sex, religion: form.religion === 'none' ? undefined : form.religion, denomination: form.religion === 'none' ? undefined : form.denomination || undefined },
                    guardian: { fullName: form.guardianName, relationship: form.relationship, phone: form.phone, email: form.email || null },
                    previousSchool: form.previousSchool || null, notes: form.notes || null,
                  },
                  actorId: persona.staffId ?? persona.id,
                },
                { onSuccess: (application) => onCreated(application.id) },
              )
            }
          >
            Save application
          </Button>
        </>
      }
    >
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Place sought</legend>
        <Field label="Campus">{(id) => <Select id={id} value={form.campusId} onValueChange={(value) => set('campusId', value)} options={lookups.school!.campuses.filter((campus) => !persona.campusId || campus.id === persona.campusId).map((campus) => ({ value: campus.id, label: campus.name }))} />}</Field>
        <Field label="Class level">{(id) => <Select id={id} value={form.levelSought} onValueChange={(value) => set('levelSought', value)} options={LEVEL_LADDER.map((ladderLevel) => ({ value: ladderLevel, label: ladderLevel }))} />}</Field>
        {senior && <Field label="Stream">{(id) => <Select id={id} value={form.stream} onValueChange={(value) => set('stream', value as SeniorStream)} options={SENIOR_STREAMS.map((seniorStream) => ({ value: seniorStream, label: seniorStream }))} />}</Field>}
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Child</legend>
        <Field label="First name">{(id) => <Input id={id} value={form.firstName} onChange={(event) => set('firstName', event.target.value)} />}</Field>
        <Field label="Middle name (optional)">{(id) => <Input id={id} value={form.middleName} onChange={(event) => set('middleName', event.target.value)} />}</Field>
        <Field label="Surname">{(id) => <Input id={id} value={form.lastName} onChange={(event) => set('lastName', event.target.value)} />}</Field>
        <Field label="Date of birth" hint={`Age ${age} on 1 September${usual !== null && Math.abs(age - usual) > 1 ? ` · usual for ${form.levelSought}: ${usual}` : ''}`}>
          {(id) => <DatePicker id={id} value={form.dateOfBirth} onChange={(value) => set('dateOfBirth', value)} min="2005-01-01" max={addDays(DEMO_TODAY, -1)} monthYearPicker />}
        </Field>
        <Field label="Sex">{(id) => <Select id={id} value={form.sex} onValueChange={(value) => set('sex', value as 'F' | 'M')} options={[{ value: 'F', label: 'Girl' }, { value: 'M', label: 'Boy' }]} />}</Field>
        <Field label="Religion (optional)" hint="Only if the family wants to share it. Seen by school leadership only.">{(id) => <Select id={id} value={form.religion} onValueChange={(value) => set('religion', value)} options={[{ value: 'none', label: 'Not stated' }, ...RELIGIONS.map((religionOption) => ({ value: religionOption, label: religionOption }))]} />}</Field>
        {form.religion !== 'none' && <Field label="Denomination (optional)" hint="e.g. Catholic, Anglican, Pentecostal, Sunni">{(id) => <Input id={id} value={form.denomination} onChange={(event) => set('denomination', event.target.value)} />}</Field>}
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Parent or guardian</legend>
        <Field label="Full name">{(id) => <Input id={id} value={form.guardianName} onChange={(event) => set('guardianName', event.target.value)} />}</Field>
        <Field label="Relationship">{(id) => <Select id={id} value={form.relationship} onValueChange={(value) => set('relationship', value as Guardian['relationship'])} options={['Mother', 'Father', 'Guardian'].map((relationshipOption) => ({ value: relationshipOption, label: relationshipOption }))} />}</Field>
        <Field label="Phone" hint="e.g. 0803 123 4567">{(id) => <Input id={id} type="tel" value={form.phone} onChange={(event) => set('phone', event.target.value)} />}</Field>
        <Field label="Email (optional)">{(id) => <Input id={id} type="email" value={form.email} onChange={(event) => set('email', event.target.value)} />}</Field>
      </fieldset>
      <Field label="Previous school (optional)">{(id) => <Input id={id} value={form.previousSchool} onChange={(event) => set('previousSchool', event.target.value)} />}</Field>
      <Field label="Notes (optional)">{(id) => <Textarea id={id} rows={2} value={form.notes} onChange={(event) => set('notes', event.target.value)} />}</Field>
      <ErrorNote error={create.error} />
    </Modal>
  );
}

/** Upload a CSV of applicants: preview every row (with what is wrong), then import the valid ones. */
function BulkUploadModal({ persona, defaultCampus, onClose }: { persona: Persona; defaultCampus: string | null; onClose: () => void }) {
  const lookups = useLookups();
  const importApps = useImportApplications();
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<{ rows: ApplicantRow[]; problem: string | null } | null>(null);
  const [results, setResults] = useState<{ line: number; name: string; ok: boolean; detail: string }[] | null>(null);
  const campuses = lookups.school!.campuses.filter((campus) => !persona.campusId || campus.id === persona.campusId);
  const ready = parsed?.rows.filter((row) => row.input) ?? [];

  const read = async (file: File | undefined) => {
    setResults(null);
    if (!file) return;
    setFileName(file.name);
    if (!/\.csv$/i.test(file.name)) return setParsed({ rows: [], problem: 'Upload a .csv file. In Excel or Google Sheets, use File › Save as / Download › CSV.' });
    if (file.size > 1_000_000) return setParsed({ rows: [], problem: 'That file is too large (over 1 MB).' });
    setParsed(applicantRowsFromCsv(await file.text(), campuses, persona.campusId ?? defaultCampus));
  };

  const template = () => {
    const url = URL.createObjectURL(new Blob([applicantTemplate()], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nurtura-applicants-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const run = () =>
    importApps.mutate(
      { inputs: ready.map((applicantRow) => applicantRow.input!), actorId: persona.staffId ?? persona.id },
      { onSuccess: (importResults) => setResults(importResults.map((outcome, index) => ({ line: ready[index]!.line, name: ready[index]!.name, ok: outcome.ok, detail: outcome.ok ? outcome.reference : outcome.error }))) },
    );

  return (
    <Modal
      open
      size="xl"
      title="Bulk upload applicants"
      onClose={onClose}
      footer={results ? <Button onClick={onClose}>Done</Button> : <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={ready.length === 0} busy={importApps.isPending} onClick={run}>Import {ready.length} applicant{ready.length === 1 ? '' : 's'}</Button></>}
    >
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
        <li>Download the template and fill one row per child. Required: first and last name, date of birth, sex, class level, parent name and phone. Middle name, religion and denomination are optional.</li>
        <li>Save it as CSV and upload it here. Each row becomes a new application you then move through assessment, offer and enrolment as usual.</li>
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={template}><Download className="size-4" aria-hidden /> Download template</Button>
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800 focus-within:ring-2 focus-within:ring-brand-100">
          <Upload className="size-4" aria-hidden /> Choose CSV file
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(event) => { void read(event.target.files?.[0]); event.target.value = ''; }} />
        </label>
        {fileName && <span className="text-sm text-muted">{fileName}</span>}
      </div>
      {!persona.campusId && !defaultCampus && <p className="text-xs text-muted">Rows without a campus column need one: use the campus code ({campuses.map((campus) => campus.code).join(', ')}) or choose a campus at the top of the page first.</p>}
      {parsed?.problem && <ErrorNote error={new Error(parsed.problem)} />}
      {parsed && !parsed.problem && !results && (
        <>
          <p className="text-sm"><span className="font-semibold text-ok">{ready.length} ready</span>{parsed.rows.length > ready.length && <> · <span className="font-semibold text-bad">{parsed.rows.length - ready.length} need fixing</span> (they will be skipped; fix them in the file and upload again)</>}</p>
          <div className="max-h-80 overflow-y-auto rounded-lg border border-line">
            <Table>
              <thead><tr><th>Line</th><th>Child</th><th>Class</th><th>Check</th></tr></thead>
              <tbody>
                {parsed.rows.map((row) => (
                  <tr key={row.line}>
                    <td className="tabular-nums text-muted">{row.line}</td>
                    <td className="font-medium">{row.name}</td>
                    <td>{row.input ? `${row.input.levelSought}${row.input.stream ? ` · ${row.input.stream}` : ''} · ${lookups.campusName(row.input.campusId)}` : '—'}</td>
                    <td>{row.input ? <Badge tone="ok">Ready</Badge> : <span className="text-xs text-bad">{row.errors.join('; ')}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </>
      )}
      {results && (
        <>
          <p className="text-sm"><span className="font-semibold text-ok">{results.filter((result) => result.ok).length} imported</span>{results.some((result) => !result.ok) && <> · <span className="font-semibold text-bad">{results.filter((result) => !result.ok).length} not imported</span></>}</p>
          <div className="max-h-80 overflow-y-auto rounded-lg border border-line">
            <Table>
              <thead><tr><th>Line</th><th>Child</th><th>Result</th></tr></thead>
              <tbody>
                {results.map((result) => (
                  <tr key={result.line}>
                    <td className="tabular-nums text-muted">{result.line}</td>
                    <td className="font-medium">{result.name}</td>
                    <td>{result.ok ? <span className="font-mono text-xs">{result.detail}</span> : <span className="text-xs text-bad">{result.detail}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </>
      )}
      <ErrorNote error={importApps.error} />
    </Modal>
  );
}
