import { Link } from '@tanstack/react-router';
import { Info, Search } from 'lucide-react';
import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SortHeader, useSort } from '../components/sorting';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, LabeledSelect, Loading, Modal, PageHeader, Stat, Table, Textarea } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAcknowledgeWarning, useAnalytics, useAskQuestion, useClassGroups, useStudents } from '../data/queries';
import { type AnalyticsQuestion, QUESTION_LABEL, QUESTION_NEEDS, type QuestionKind } from '../domain/query';
import type { Persona } from '../data/types';
import { can, teacherClassIds } from '../domain/access';
import { THRESHOLDS } from '../domain/analytics';
import { formatDate } from '../domain/dates';
import { usePersona, useSession } from '../session';
import { GuideLink } from './Guide';

/** Plain-language meaning of the figures, shown in info tips beside the column headings. */
const HINTS = {
  attendance: 'Share of school days each student was present or late, over the last 11 school days.',
  caAverage: 'Average continuous assessment (CA) score this term: the 1st and 2nd CA marks as a percentage, counting subjects where both have been entered.',
  feesPaid: 'Share of this term’s invoiced fees that has been paid.',
  prompts: `Early-warning prompts: how many students have at least one sign worth a conversation, such as attendance below ${THRESHOLDS.attendanceBelow}%, a CA average below ${THRESHOLDS.caAverageBelow}% or a drop of ${THRESHOLDS.dropPoints}+ points on last term. A prompt is not a label or a prediction, and nothing happens automatically. The list is under “Early-warning prompts” above.`,
};

const formatStat = (value: number | null, suffix = '%') => (value === null ? '—' : `${value}${suffix}`);

export function AnalyticsPage() {
  const persona = usePersona();
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const leader = can(persona, 'classes.view');
  const finance = can(persona, 'fees.view_school');
  const classIds = leader ? undefined : teacherClassIds(persona);
  const data = useAnalytics({ campusId: scope, classGroupIds: classIds, includeFinance: finance });
  const students = useStudents({ includeLeft: false });
  const lookups = useLookups();
  const [noting, setNoting] = useState<string | null>(null);
  const campusSort = useSort(data.data?.campuses ?? [], {
    campus: (campus) => lookups.campusName(campus.id), attendance: (campus) => campus.attendance, average: (campus) => campus.average, collected: (campus) => campus.collected,
  }, { key: 'campus', direction: 'asc' });
  const classSort = useSort(data.data?.classes ?? [], {
    name: (classGroup) => lookups.className(classGroup.id), students: (classGroup) => classGroup.students, attendance: (classGroup) => classGroup.attendance,
    average: (classGroup) => classGroup.average, collected: (classGroup) => classGroup.collected, prompts: (classGroup) => classGroup.flagged,
  }, { key: 'name', direction: 'asc' });
  if (data.isLoading || students.isLoading || !lookups.ready) return <Loading />;
  const analytics = data.data!;
  const name = (id: string) => { const student = students.data!.find((candidate) => candidate.id === id); return student ? `${student.firstName} ${student.lastName}` : 'Student'; };
  const total = analytics.campuses.reduce((runningTotal, campus) => runningTotal + campus.students, 0);
  const checkIns = analytics.warnings.filter((warning) => warning.level === 'check_in');

  return (
    <>
      <PageHeader title={leader ? 'Analytics' : 'My classes at a glance'} subtitle="Attendance, assessment and fees across the school, with early-warning prompts. Figures come straight from the records teachers keep." actions={<GuideLink topic="analytics" />} />
      <QuestionBuilder persona={persona} scope={scope} finance={finance} classIds={classIds} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students" value={total} />
        <Stat label="Attendance, last 11 days" value={formatStat(weightedAverage(analytics.campuses.map((campus) => [campus.attendance, campus.students])))} />
        <Stat label="CA average this term" value={formatStat(weightedAverage(analytics.campuses.map((campus) => [campus.average, campus.students])))} />
        <Stat label="Suggested check-ins" value={checkIns.length} hint={`${analytics.warnings.length - checkIns.length} to keep an eye on`} tone={checkIns.length ? 'warn' : 'ok'} />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Daily attendance" subtitle="Share of students present or late each school day" />
          <TrendChart points={analytics.trend} />
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="By campus" />
          <Table>
            <thead><tr><SortHeader {...campusSort.header('campus')}>Campus</SortHeader><SortHeader {...campusSort.header('attendance')} align="right" hint={HINTS.attendance}>Attendance</SortHeader><SortHeader {...campusSort.header('average')} align="right" hint={HINTS.caAverage}>CA avg</SortHeader>{finance && <SortHeader {...campusSort.header('collected')} align="right" hint={HINTS.feesPaid}>Fees paid</SortHeader>}</tr></thead>
            <tbody className="tabular-nums">{campusSort.sorted.map((campus) => <tr key={campus.id}><td>{lookups.campusName(campus.id)}</td><td className="text-right">{formatStat(campus.attendance)}</td><td className="text-right">{formatStat(campus.average)}</td>{finance && <td className="text-right">{formatStat(campus.collected)}</td>}</tr>)}</tbody>
          </Table>
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader title="Early-warning prompts" subtitle="A prompt to talk with the child, the teacher and the family. Not a prediction or a label, and nothing happens automatically." />
        <p className="flex gap-2 border-b border-line bg-canvas px-5 py-2.5 text-xs text-muted"><Info className="size-4 shrink-0" aria-hidden />Rules, applied to every child the same way: attendance below {THRESHOLDS.attendanceBelow}%; CA average below {THRESHOLDS.caAverageBelow}%; a drop of {THRESHOLDS.dropPoints}+ points on last term{finance ? `; more than ${THRESHOLDS.unpaidShareAbove * 100}% of fees unpaid (finance only, never shown to teachers)` : ''}. Two or more attendance or assessment prompts suggest a check-in; unpaid fees alone never flag a child.</p>
        {analytics.warnings.length === 0 ? <EmptyState title="No prompts" /> : (
          <ul className="divide-y divide-line">
            {[...analytics.warnings].sort((first, second) => (first.level === second.level ? 0 : first.level === 'check_in' ? -1 : 1)).map((warning) => (
              <li key={warning.studentId} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium"><Link to="/students/$studentId" params={{ studentId: warning.studentId }} className="hover:text-brand-700">{name(warning.studentId)}</Link> <span className="font-normal text-muted">· {lookups.className(warning.classGroupId).split(' – ')[0]}</span></p>
                  <ul className="mt-1 space-y-0.5">{warning.indicators.map((indicator) => <li key={indicator.key}><span className="font-medium">{indicator.label}:</span> <span className="text-muted">{indicator.detail}</span></li>)}</ul>
                  {warning.notes.map((note, index) => <p key={index} className="mt-1 text-xs text-muted">Noted {formatDate(note.at, { day: 'numeric', month: 'short' })} by {lookups.staffName(note.by)}: {note.note}</p>)}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={warning.level === 'check_in' ? 'warn' : 'neutral'}>{warning.level === 'check_in' ? 'Suggest a check-in' : 'Keep an eye'}</Badge>
                  <Button variant="ghost" onClick={() => setNoting(warning.studentId)}>Note action</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="By class" />
        <Table>
          <thead>
            <tr>
              <SortHeader {...classSort.header('name')}>Class</SortHeader>
              <SortHeader {...classSort.header('students')} align="right">Students</SortHeader>
              <SortHeader {...classSort.header('attendance')} align="right" hint={HINTS.attendance}>Attendance</SortHeader>
              <SortHeader {...classSort.header('average')} align="right" hint={HINTS.caAverage}>CA avg</SortHeader>
              {finance && <SortHeader {...classSort.header('collected')} align="right" hint={HINTS.feesPaid}>Fees paid</SortHeader>}
              <SortHeader {...classSort.header('prompts')} align="right" hint={HINTS.prompts}>Prompts</SortHeader>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {classSort.sorted.map((classGroup) => (
              <tr key={classGroup.id}><td className="font-sans"><Link to="/classes/$classId" params={{ classId: classGroup.id }} className="hover:text-brand-700">{lookups.className(classGroup.id)}</Link></td><td className="text-right">{classGroup.students}</td><td className="text-right">{formatStat(classGroup.attendance)}</td><td className="text-right">{formatStat(classGroup.average)}</td>{finance && <td className="text-right">{formatStat(classGroup.collected)}</td>}<td className="text-right">{classGroup.flagged || ''}</td></tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {noting && <NoteModal studentId={noting} name={name(noting)} persona={persona} onClose={() => setNoting(null)} />}
    </>
  );
}

function weightedAverage(weightedValues: [number | null, number][]): number | null {
  const knownValues = weightedValues.filter((pair): pair is [number, number] => pair[0] !== null);
  const totalWeight = knownValues.reduce((total, [, weight]) => total + weight, 0);
  return totalWeight ? Math.round((knownValues.reduce((total, [value, weight]) => total + value * weight, 0) / totalWeight) * 10) / 10 : null;
}

function TrendChart({ points }: { points: { date: string; rate: number | null }[] }) {
  const data = points.filter((point): point is { date: string; rate: number } => point.rate !== null).map((point) => ({ ...point, label: formatDate(point.date, { day: 'numeric', month: 'short' }) }));
  if (data.length < 2) return <EmptyState title="Not enough days yet" />;
  return (
    <figure className="p-5">
      <div className="h-56" role="img" aria-label={`Daily attendance from ${data[0]!.rate}% to ${data.at(-1)!.rate}%`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="var(--color-line)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis domain={[80, 100]} ticks={[80, 90, 100]} tickFormatter={(value: number) => `${value}%`} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} />
            <Tooltip formatter={(value) => [`${value}%`, 'Present or late']} labelStyle={{ fontWeight: 600 }} contentStyle={{ borderRadius: 8, border: '1px solid var(--color-line)', fontSize: 13 }} />
            <Line type="monotone" dataKey="rate" stroke="var(--color-brand-600)" strokeWidth={2.5} dot={{ r: 3.5, fill: 'var(--color-brand-700)', strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{data.map((point) => `${point.label}: ${point.rate}%`).join('; ')}</figcaption>
    </figure>
  );
}

function NoteModal({ studentId, name, persona, onClose }: { studentId: string; name: string; persona: Persona; onClose: () => void }) {
  const acknowledge = useAcknowledgeWarning();
  const [note, setNote] = useState('');
  return (
    <Modal open title={`Note an action for ${name}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={acknowledge.isPending} onClick={() => acknowledge.mutate({ studentId, note, by: persona.staffId ?? persona.id }, { onSuccess: onClose })}>Save note</Button></>}>
      <Field label="What was agreed?" hint="For example: form teacher to call the family this week; extra reading practice at lunchtime.">{(id) => <Textarea id={id} rows={3} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      <ErrorNote error={acknowledge.error} />
    </Modal>
  );
}

const LIMITS = [3, 5, 10, 20];
const SCORE_MARKS = [40, 45, 50, 60, 70];
const ATTENDANCE_MARKS = [75, 80, 85, 90, 95];

/**
 * Ask the records a question by choosing from dropdowns, e.g. "Top 5 students by Mathematics, JSS 1A".
 * Rule-based, not AI: only questions the records can answer exactly are offered.
 */
function QuestionBuilder({ persona, scope, finance, classIds }: { persona: Persona; scope: string | null; finance: boolean; classIds?: string[] }) {
  const lookups = useLookups();
  const classes = useClassGroups(scope);
  const ask = useAskQuestion();
  const [analyticsQuestion, setAnalyticsQuestion] = useState<AnalyticsQuestion>({ kind: 'top', measure: 'overall', classGroupId: 'all', limit: 5, threshold: 50 });
  const mine = (classes.data ?? []).filter((classGroup) => !classIds || classIds.includes(classGroup.id));
  const inView = analyticsQuestion.classGroupId === 'all' ? mine : mine.filter((classGroup) => classGroup.id === analyticsQuestion.classGroupId);
  const subjects = [...new Set(inView.flatMap((classGroup) => classGroup.subjects))].sort();
  const needs = QUESTION_NEEDS[analyticsQuestion.kind];
  const kinds = (Object.keys(QUESTION_LABEL) as QuestionKind[]).filter((questionKind) => finance || !QUESTION_NEEDS[questionKind].finance);
  const set = (patch: Partial<AnalyticsQuestion>) => { ask.reset(); setAnalyticsQuestion((previous) => ({ ...previous, ...patch })); };
  const setKind = (kind: QuestionKind) => {
    // A subject-only question needs a subject; switch away from overall/attendance if so.
    const measure = QUESTION_NEEDS[kind].measure === 'subject' && !analyticsQuestion.measure.startsWith('subject:') ? (`subject:${subjects[0] ?? ''}` as const) : analyticsQuestion.measure;
    set({ kind, measure, threshold: analyticsQuestion.measure === 'attendance' ? 85 : 50 });
  };
  const measureOptions = [
    ...(needs.measure === 'any' ? [{ value: 'overall', label: 'Overall average' }, { value: 'attendance', label: 'Attendance' }] : []),
    ...subjects.map((subject) => ({ value: `subject:${subject}`, label: subject })),
  ];
  // Keep the subject valid when the class changes.
  const measure = measureOptions.some((measureOption) => measureOption.value === analyticsQuestion.measure) ? analyticsQuestion.measure : (measureOptions[0]?.value as AnalyticsQuestion['measure'] | undefined);
  const marks = measure === 'attendance' ? ATTENDANCE_MARKS : SCORE_MARKS;

  return (
    <Card className="mb-6">
      <CardHeader title="Ask a question" subtitle="Choose what you want to know. Answers come straight from attendance, scores and fee records." />
      <form
        className="flex flex-wrap items-end gap-3 p-5"
        onSubmit={(event) => { event.preventDefault(); if (measure) ask.mutate({ question: { ...analyticsQuestion, measure }, viewerStaffId: persona.staffId ?? persona.id, campusId: scope }); }}
      >
        <LabeledSelect className="w-full sm:w-64" caption="Show me" label="Question" value={analyticsQuestion.kind} onValueChange={(value) => setKind(value as QuestionKind)} options={kinds.map((kind) => ({ value: kind, label: QUESTION_LABEL[kind] }))} />
        {needs.limit && <LabeledSelect className="w-28" caption="How many" value={String(analyticsQuestion.limit)} onValueChange={(value) => set({ limit: Number(value) })} options={LIMITS.map((limit) => ({ value: String(limit), label: String(limit) }))} />}
        {needs.measure && <LabeledSelect className="w-full sm:w-56" caption={needs.measure === 'subject' ? 'Subject' : 'By'} label="Measure" value={measure ?? ''} onValueChange={(value) => set({ measure: value as AnalyticsQuestion['measure'], threshold: value === 'attendance' ? 85 : 50 })} options={measureOptions} />}
        {needs.threshold && <LabeledSelect className="w-32" caption="Below" value={String(analyticsQuestion.threshold)} onValueChange={(value) => set({ threshold: Number(value) })} options={marks.map((mark) => ({ value: String(mark), label: `${mark}%` }))} />}
        <LabeledSelect className="w-full sm:w-60" caption="In" label="Class" value={analyticsQuestion.classGroupId} onValueChange={(value) => set({ classGroupId: value })} options={[{ value: 'all', label: classIds ? 'All my classes' : scope ? `All classes, ${lookups.campusName(scope)}` : 'All classes' }, ...mine.map((classGroup) => ({ value: classGroup.id, label: classGroup.displayName }))]} />
        <Button type="submit" busy={ask.isPending} disabled={!measure && !!needs.measure}><Search className="size-4" aria-hidden /> Ask</Button>
      </form>
      <ErrorNote error={ask.error} />
      {ask.data && (
        <div className="border-t border-line">
          <p className="px-5 pt-4 font-semibold">{ask.data.sentence}</p>
          {ask.data.note && <p className="px-5 pt-1 text-sm text-muted">{ask.data.note}</p>}
          {ask.data.rows.length > 0 && (
            <Table>
              <thead><tr>{ask.data.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
              <tbody className="tabular-nums">
                {ask.data.rows.map((row) => (
                  <tr key={row.key}>
                    {row.cells.map((cell, columnIndex) => (
                      <td key={columnIndex}>{row.studentId && ask.data!.columns[columnIndex] === 'Student' ? <Link to="/students/$studentId" params={{ studentId: row.studentId }} className="font-medium hover:text-brand-700">{cell}</Link> : cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
      )}
    </Card>
  );
}
