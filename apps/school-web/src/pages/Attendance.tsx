import clsx from 'clsx';
import { CheckCheck, CloudOff, History, Info } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SortHeader, useSort } from '../components/sorting';
import { Badge, Button, Card, CardHeader, ErrorNote, Field, LabeledSelect, Loading, Modal, PageHeader, Select, Table, Textarea, toast } from '../components/ui';
import type { Register } from '../data/api';
import { useLookups } from '../data/lookups';
import { useClassGroups, useCorrectEntry, useRegister, useSubmitRegister } from '../data/queries';
import type { AttendanceEntry, AttendanceStatus } from '../data/types';
import { can, formClassIds } from '../domain/access';
import { ATTENDANCE_LABEL, statusForArrival, summarise, timesFor, validateCorrection } from '../domain/attendance';
import { CardScanner } from '../components/CardScanner';
import { type CardScan, clockNow } from '../domain/idcard';
import { DatePicker } from '../components/DatePicker';
import { isSchoolDay } from '../domain/calendar';
import { DEMO_TODAY, formatDate, formatTime, previousSchoolDays } from '../domain/dates';
import { usePersona, useSession } from '../session';

const STATUSES: AttendanceStatus[] = ['present', 'late', 'absent', 'excused'];
const TONE: Record<AttendanceStatus, string> = {
  present: 'bg-green-600 text-white border-green-600',
  late: 'bg-amber-500 text-white border-amber-500',
  absent: 'bg-red-600 text-white border-red-600',
  excused: 'bg-blue-600 text-white border-blue-600',
};
const BADGE = { present: 'ok', late: 'warn', absent: 'bad', excused: 'info' } as const;

function Disclaimer() {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-canvas px-4 py-3 text-sm text-muted">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      Attendance records what the teacher observed at the time of the roll call. It does not show where a pupil is later in the day, and it is not a location tracker.
    </p>
  );
}

export function AttendancePage() {
  const persona = usePersona();
  const { campusId } = useSession();
  const lookups = useLookups();
  const isTeacher = persona.role === 'teacher';
  const allClasses = useClassGroups(isTeacher ? null : campusId);
  // Daily registers are taken by the class (form) teacher; a teacher may be class teacher of more than one class.
  const myForms = formClassIds(persona);
  const classes = isTeacher ? (allClasses.data ?? []).filter((classGroup) => myForms.includes(classGroup.id)) : (allClasses.data ?? []);
  const [classGroupId, setClassGroupId] = useState(myForms[0] ?? '');
  const [date, setDate] = useState(DEMO_TODAY);
  const register = useRegister(classGroupId, date);
  const dates = [DEMO_TODAY, ...previousSchoolDays(DEMO_TODAY, 9).reverse()];

  useEffect(() => {
    if (!classGroupId && classes[0]) setClassGroupId(classes[0].id);
  }, [classGroupId, classes]);

  return (
    <>
      <PageHeader title="Attendance" subtitle={isTeacher ? lookups.className(classGroupId) : 'Daily registers'} />
      <Card className="mb-6 flex flex-wrap gap-3 p-4">
        {classes.length > 1 && (
          <LabeledSelect className="w-full sm:w-72" caption="Class" value={classGroupId} onValueChange={setClassGroupId} placeholder="Choose a class" options={classes.map((classGroup) => ({ value: classGroup.id, label: classGroup.displayName }))} />
        )}
        <label className="w-full sm:w-56">
          <span className="mb-1 block text-sm font-medium">Date</span>
          <DatePicker
            label="Register date"
            value={date}
            onChange={setDate}
            min={dates.at(-1)}
            max={DEMO_TODAY}
            isDisabled={(isoDate) => !!lookups.school && !isSchoolDay(lookups.school.session, isoDate)}
            disabledHint="Weekends and school holidays are greyed out. The demo keeps the last two weeks of registers."
          />
        </label>
      </Card>
      {!classGroupId ? (
        <Card className="p-6"><p className="font-medium">You are not a class teacher this session.</p><p className="mt-1 text-sm text-muted">Daily registers are taken by each class's class teacher.</p></Card>
      ) : register.isLoading || !lookups.ready ? <Loading variant="inline" /> : register.error ? <ErrorNote error={register.error} /> : register.data!.session ? <SubmittedRegister register={register.data!} /> : <TakeRegister register={register.data!} canMark={can(persona, 'attendance.mark')} />}
    </>
  );
}

function TakeRegister({ register, canMark }: { register: Register; canMark: boolean }) {
  const persona = usePersona();
  const submit = useSubmitRegister();
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState(false);
  const marked = Object.keys(marks).length;
  const all = register.students.length;
  const lookups = useLookups();
  const times = timesFor(lookups.school?.attendanceTimes ?? [], register.classGroup.campusId, register.classGroup.section);

  // A scan marks arrival; it never overwrites a mark the teacher has already made.
  const onScan = (scan: CardScan) => {
    if (scan.kind !== 'student') return toast('That is a parent’s pickup card, not a student card.', 'bad');
    const student = register.students.find((candidate) => candidate.nurturaId === scan.nurturaId);
    if (!student) return toast('That student is not in this class.', 'bad');
    if (marks[student.id]) return toast(`${student.firstName} ${student.lastName} is already marked ${ATTENDANCE_LABEL[marks[student.id]!].toLowerCase()}.`);
    const status = statusForArrival(clockNow(), times.lateAfter);
    setMarks((previous) => ({ ...previous, [student.id]: status }));
    toast(`${student.firstName} ${student.lastName}: ${ATTENDANCE_LABEL[status].toLowerCase()}`);
  };

  const send = () => submit.mutate({ classGroupId: register.classGroup.id, date: register.date, marks, actorId: persona.staffId ?? persona.id });

  // When "connection" returns, a queued register is sent automatically (offline drafts, blueprint doc 07 §5).
  useEffect(() => {
    if (!offline && pending) {
      setPending(false);
      send();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline]);

  if (!canMark) {
    return (
      <Card className="p-6">
        <p className="font-medium">This register has not been submitted yet.</p>
        <p className="mt-1 text-sm text-muted">The class teacher takes it. You can view it once it's in.</p>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title={`Register · ${register.date === DEMO_TODAY ? 'today' : formatDate(register.date)}`}
        subtitle={`${marked} of ${all} marked · roll call ${times.rollCallAt}, late after ${times.lateAfter}`}
        action={
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-2 rounded-lg border border-line px-3 text-sm">
              <input type="checkbox" checked={offline} onChange={(event) => setOffline(event.target.checked)} /> Simulate no network
            </label>
            <Button variant="secondary" onClick={() => setMarks(Object.fromEntries(register.students.map((student) => [student.id, marks[student.id] ?? 'present'])))}>
              <CheckCheck className="size-4" aria-hidden /> Mark the rest present
            </Button>
          </div>
        }
      />
      {register.date === DEMO_TODAY && (
        <div className="border-b border-line px-5 py-3">
          <CardScanner label="Scan a student ID card to mark them in" onScan={onScan} />
          <p className="mt-1 text-xs text-muted">Scanned before {times.lateAfter} marks present, after it marks late. You can change any mark before submitting.</p>
        </div>
      )}
      <ul className="divide-y divide-line">
        {register.students.map((student) => (
          <li key={student.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <span className="font-medium">{student.firstName} {student.lastName}</span>
            <span role="radiogroup" aria-label={`Attendance for ${student.firstName} ${student.lastName}`} className="flex gap-1.5">
              {STATUSES.map((attendanceStatus) => (
                <button
                  key={attendanceStatus}
                  role="radio"
                  aria-checked={marks[student.id] === attendanceStatus}
                  onClick={() => setMarks((previous) => ({ ...previous, [student.id]: attendanceStatus }))}
                  className={clsx('min-h-10 min-w-[4.5rem] rounded-lg border px-3 text-sm font-medium', marks[student.id] === attendanceStatus ? TONE[attendanceStatus] : 'border-line bg-white hover:bg-canvas')}
                >
                  {ATTENDANCE_LABEL[attendanceStatus]}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <div className="space-y-3 border-t border-line p-5">
        {pending && (
          <p role="status" className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <CloudOff className="size-4" aria-hidden /> Not yet sent. Saved on this device and sent automatically when you're back online.
          </p>
        )}
        <ErrorNote error={submit.error} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Disclaimer />
          <Button disabled={marked < all || pending} busy={submit.isPending} onClick={() => (offline ? setPending(true) : send())}>
            Submit register
          </Button>
        </div>
      </div>
    </Card>
  );
}

function SubmittedRegister({ register }: { register: Register }) {
  const persona = usePersona();
  const lookups = useLookups();
  const [correcting, setCorrecting] = useState<AttendanceEntry | null>(null);
  const [history, setHistory] = useState<AttendanceEntry | null>(null);
  const summary = summarise(register.entries);
  const byStudent = useMemo(() => new Map(register.entries.map((entry) => [entry.studentId, entry])), [register.entries]);
  const correctionsFor = (entryId: string) => register.corrections.filter((correction) => correction.entryId === entryId);
  const mayCorrect = can(persona, 'attendance.correct') || (persona.role === 'teacher' && register.date === DEMO_TODAY);
  const rows = register.students.flatMap((student) => { const attendanceEntry = byStudent.get(student.id); return attendanceEntry ? [{ student, attendanceEntry }] : []; });
  // The register arrives in first-name order, which the pupil column reproduces.
  const { sorted, header } = useSort(rows, {
    pupil: (row) => `${row.student.firstName} ${row.student.lastName}`,
    status: (row) => ATTENDANCE_LABEL[row.attendanceEntry.status],
    recorded: (row) => row.attendanceEntry.recordedAt,
  }, { key: 'pupil', direction: 'asc' });

  return (
    <Card>
      <CardHeader
        title={`Register · ${register.date === DEMO_TODAY ? 'today' : formatDate(register.date)}`}
        subtitle={`Submitted by ${lookups.staffName(register.session!.submittedBy)} at ${formatTime(register.session!.submittedAt)} · ${summary.present} present · ${summary.late} late · ${summary.absent} absent · ${summary.excused} excused`}
      />
      <Table>
        <thead>
          <tr><SortHeader {...header('pupil')}>Pupil</SortHeader><SortHeader {...header('status')}>Status</SortHeader><SortHeader {...header('recorded')} className="hidden sm:table-cell">Recorded</SortHeader><th><span className="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          {sorted.map(({ student, attendanceEntry }) => {
            const corrected = correctionsFor(attendanceEntry.id).length > 0;
            return (
              <tr key={student.id}>
                <td className="font-medium">{student.firstName} {student.lastName}</td>
                <td><span className="flex items-center gap-2"><Badge tone={BADGE[attendanceEntry.status]}>{ATTENDANCE_LABEL[attendanceEntry.status]}</Badge>{corrected && <Badge>Corrected</Badge>}</span></td>
                <td className="hidden text-muted sm:table-cell">{lookups.staffName(attendanceEntry.recordedBy)}, {formatTime(attendanceEntry.recordedAt)}</td>
                <td className="text-right whitespace-nowrap">
                  <button onClick={() => setHistory(attendanceEntry)} className="rounded p-2 text-muted hover:bg-canvas" aria-label={`History for ${student.firstName}`}><History className="size-4" /></button>
                  {mayCorrect && <Button variant="ghost" onClick={() => setCorrecting(attendanceEntry)}>Correct</Button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      <div className="border-t border-line p-5"><Disclaimer /></div>
      {correcting && <CorrectionModal entry={correcting} onClose={() => setCorrecting(null)} />}
      {history && (
        <Modal open title="Entry history" onClose={() => setHistory(null)}>
          <ol className="space-y-3 text-sm">
            <li className="rounded-lg bg-canvas p-3">
              <p className="font-medium">Recorded {ATTENDANCE_LABEL[correctionsFor(history.id)[0]?.previous ?? history.status]}</p>
              <p className="text-muted">{lookups.staffName(history.recordedBy)} · {formatDate(history.date)} {formatTime(history.recordedAt)}</p>
            </li>
            {correctionsFor(history.id).map((attendanceCorrection) => (
              <li key={attendanceCorrection.id} className="rounded-lg border border-line p-3">
                <p className="font-medium">Corrected {ATTENDANCE_LABEL[attendanceCorrection.previous]} → {ATTENDANCE_LABEL[attendanceCorrection.next]}</p>
                <p className="text-muted">{lookups.staffName(attendanceCorrection.correctedBy)} · {formatDate(attendanceCorrection.correctedAt)} {formatTime(attendanceCorrection.correctedAt)}</p>
                <p className="mt-1">Reason: {attendanceCorrection.reason}</p>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted">The original value, who recorded it, when, and every correction with its reason are kept permanently.</p>
        </Modal>
      )}
    </Card>
  );
}

function CorrectionModal({ entry, onClose }: { entry: AttendanceEntry; onClose: () => void }) {
  const persona = usePersona();
  const correct = useCorrectEntry();
  const [next, setNext] = useState<AttendanceStatus>(entry.status === 'absent' ? 'late' : 'absent');
  const [reason, setReason] = useState('');
  const problem = validateCorrection(entry.status, next, reason);

  return (
    <Modal
      open
      title="Correct attendance entry"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={!!problem} busy={correct.isPending} onClick={() => correct.mutate({ entryId: entry.id, next, reason, actorId: persona.staffId ?? persona.id }, { onSuccess: onClose })}>
            Save correction
          </Button>
        </>
      }
    >
      <p className="text-sm">Currently <strong>{ATTENDANCE_LABEL[entry.status]}</strong>. The original stays in the history.</p>
      <Field label="Correct to">
        {(id) => (
          <Select id={id} value={next} onValueChange={(value) => setNext(value as AttendanceStatus)} options={STATUSES.filter((attendanceStatus) => attendanceStatus !== entry.status).map((attendanceStatus) => ({ value: attendanceStatus, label: ATTENDANCE_LABEL[attendanceStatus] }))} />
        )}
      </Field>
      <Field label="Reason" hint="Required. For example: arrived 8:40 with parent; gate register confirms.">
        {(id) => <Textarea id={id} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />}
      </Field>
      <ErrorNote error={correct.error} />
    </Modal>
  );
}
