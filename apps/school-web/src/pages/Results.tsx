import clsx from 'clsx';
import { Lock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ReportCardView } from '../components/ReportCardView';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, LabeledSelect, Loading, PageHeader, Select, Table } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useGuardian, useReportCards, useResultsProgress, useSaveScores, useScores, useStudents } from '../data/queries';
import type { AssessmentComponent, ScoreRow } from '../data/types';
import { can, subjectsTaught, teacherClassIds } from '../domain/access';
import { DEMO_TODAY, formatDate } from '../domain/dates';
import { gradeFor, parseScore, totalOf } from '../domain/grading';
import { usePersona, useSession } from '../session';

export function ResultsPage() {
  const persona = usePersona();
  if (persona.role === 'parent' || persona.role === 'adult_student') return <ParentResults />;
  if (can(persona, 'results.enter')) return <ScoreEntry />;
  if (can(persona, 'results.view_progress')) return <ResultsProgressView />;
  return <ErrorNote error={new Error('Results are not available for your role.')} />;
}

// Teachers: enter scores for any class and subject they teach ------------------------------------------

function ScoreEntry() {
  const persona = usePersona();
  const lookups = useLookups();
  const classIds = teacherClassIds(persona).filter((id) => subjectsTaught(persona, id).length > 0);
  const [classGroupId, setClassGroupId] = useState(classIds[0] ?? '');
  const subjects = subjectsTaught(persona, classGroupId);
  const [subject, setSubject] = useState(subjects.includes('Phonics') ? 'Phonics' : subjects.includes('Mathematics') ? 'Mathematics' : subjects[0] ?? '');
  const scores = useScores(classGroupId, subject);
  const students = useStudents({ classGroupId });
  const save = useSaveScores();
  const [edits, setEdits] = useState<Record<string, Partial<Record<AssessmentComponent['key'], string>>>>({});
  const [saved, setSaved] = useState(false);
  useEffect(() => { setEdits({}); setSaved(false); }, [classGroupId, subject]);

  const setup = lookups.school?.assessment;
  const examOpen = !!setup && DEMO_TODAY >= setup.examWindow.startsOn;
  const nameOf = useMemo(() => new Map((students.data ?? []).map((student) => [student.id, `${student.firstName} ${student.lastName}`])), [students.data]);

  if (!setup || scores.isLoading || students.isLoading) return <Loading />;
  const rows = [...(scores.data ?? [])].sort((first, second) => (nameOf.get(first.studentId) ?? '').localeCompare(nameOf.get(second.studentId) ?? ''));
  const valueOf = (row: ScoreRow, assessmentComponent: AssessmentComponent) => edits[row.studentId]?.[assessmentComponent.key] ?? (row[assessmentComponent.key] === null ? '' : String(row[assessmentComponent.key]));
  const parsed = rows.map((row) => {
    const out: Pick<ScoreRow, 'studentId' | 'ca1' | 'ca2' | 'exam'> = { studentId: row.studentId, ca1: null, ca2: null, exam: null };
    const errors: Partial<Record<AssessmentComponent['key'], string>> = {};
    for (const component of setup.components) {
      const parsedScore = parseScore(valueOf(row, component), component);
      out[component.key] = parsedScore.value;
      if (parsedScore.error) errors[component.key] = parsedScore.error;
    }
    return { out, errors };
  });
  const dirty = Object.keys(edits).length > 0;
  const hasErrors = parsed.some((parsedRow) => Object.keys(parsedRow.errors).length > 0);
  const entered = (key: AssessmentComponent['key']) => parsed.filter((parsedRow) => parsedRow.out[key] !== null).length;

  return (
    <>
      <PageHeader title="Results" subtitle={`${lookups.school?.currentTerm} · score entry`} />
      <Card className="mb-6 flex flex-wrap gap-3 p-4">
        <LabeledSelect className="w-full sm:w-72" caption="Class" value={classGroupId} onValueChange={(value) => { setClassGroupId(value); setSubject(subjectsTaught(persona, value)[0] ?? ''); }} options={classIds.map((id) => ({ value: id, label: lookups.className(id) }))} />
        <LabeledSelect className="w-full sm:w-64" caption="Subject" value={subject} onValueChange={setSubject} options={subjects.map((subjectOption) => ({ value: subjectOption, label: subjectOption }))} />
      </Card>

      <Card>
        <CardHeader
          title={`${subject} · ${lookups.className(classGroupId)}`}
          subtitle={setup.components.map((component) => `${component.label}: ${entered(component.key)}/${rows.length} entered`).join(' · ')}
          action={
            <div className="flex items-center gap-3">
              {saved && !dirty && <Badge tone="ok">Saved</Badge>}
              {dirty && <Badge tone="warn">Unsaved changes</Badge>}
              <Button
                disabled={!dirty || hasErrors}
                busy={save.isPending}
                onClick={() =>
                  save.mutate(
                    { classGroupId, subject, rows: parsed.filter((parsedRow) => edits[parsedRow.out.studentId]).map((parsedRow) => parsedRow.out), actorId: persona.staffId ?? persona.id },
                    { onSuccess: () => { setEdits({}); setSaved(true); } },
                  )
                }
              >
                Save scores
              </Button>
            </div>
          }
        />
        {rows.length === 0 ? <EmptyState title="No pupils in this class" /> : (
          <Table>
            <thead>
              <tr>
                <th>Pupil</th>
                {setup.components.map((component) => <th key={component.key} className="text-right">{component.label} ({component.max})</th>)}
                <th className="text-right">Total</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const parsedRow = parsed[index]!;
                const { total, complete } = totalOf(parsedRow.out);
                return (
                  <tr key={row.studentId}>
                    <td className="font-medium">{nameOf.get(row.studentId)}</td>
                    {setup.components.map((component) => {
                      const locked = component.key === 'exam' && !examOpen;
                      const componentError = parsedRow.errors[component.key];
                      return (
                        <td key={component.key} className="text-right">
                          {locked ? (
                            <span className="inline-flex items-center gap-1 text-xs text-muted" title={`Opens ${formatDate(setup.examWindow.startsOn)}`}><Lock className="size-3" aria-hidden /> From {formatDate(setup.examWindow.startsOn, { day: 'numeric', month: 'short' })}</span>
                          ) : (
                            <input
                              aria-label={`${component.label} for ${nameOf.get(row.studentId)}`}
                              aria-invalid={!!componentError}
                              title={componentError}
                              inputMode="decimal"
                              value={valueOf(row, component)}
                              onChange={(event) => setEdits((previous) => ({ ...previous, [row.studentId]: { ...previous[row.studentId], [component.key]: event.target.value } }))}
                              className={clsx('w-16 rounded-lg border px-2 py-1.5 text-right tabular-nums focus:outline-none focus:ring-2', componentError ? 'border-bad focus:ring-red-100' : 'border-line focus:border-brand-600 focus:ring-brand-100')}
                            />
                          )}
                        </td>
                      );
                    })}
                    <td className="text-right font-semibold tabular-nums">{total}</td>
                    <td>{complete ? gradeFor(total, setup.bands).grade : <span className="text-xs text-muted">After exam</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        {hasErrors && <div className="border-t border-line px-5 py-3"><ErrorNote error={new Error('Some scores are above the maximum or not numbers. Hover a red box to see why.')} /></div>}
        <ErrorNote error={save.error} />
      </Card>
    </>
  );
}

// Leadership: who has entered what ------------------------------------------------------------------

function ResultsProgressView() {
  const { campusId } = useSession();
  const lookups = useLookups();
  const progress = useResultsProgress(campusId);
  if (progress.isLoading || !lookups.ready) return <Loading />;
  const setup = lookups.school!.assessment;
  const byClass = new Map<string, typeof progress.data>();
  for (const classProgress of progress.data ?? []) byClass.set(classProgress.classGroupId, [...(byClass.get(classProgress.classGroupId) ?? []), classProgress]);
  const cell = (done: number, of: number) => <span className={clsx('tabular-nums', done === of ? 'text-ok' : done === 0 ? 'text-muted' : 'text-warn')}>{done}/{of}</span>;

  return (
    <>
      <PageHeader title="Results" subtitle={`${lookups.school?.currentTerm} · score entry progress`} />
      <p className="mb-6 rounded-lg bg-canvas px-4 py-3 text-sm text-muted">
        Examinations run {formatDate(setup.examWindow.startsOn, { day: 'numeric', month: 'short' })}–{formatDate(setup.examWindow.endsOn, { day: 'numeric', month: 'short' })}. After exam scores are in, class teachers submit, leadership approves and report cards are published to parents.
      </p>
      <div className="space-y-6">
        {[...byClass.entries()].map(([classId, rows]) => (
          <Card key={classId}>
            <CardHeader title={lookups.className(classId)} subtitle={`Class teacher: ${lookups.staffName(lookups.classGroup(classId)?.classTeacherId ?? '')}`} />
            <Table>
              <thead><tr><th>Subject</th><th className="hidden sm:table-cell">Teacher</th>{setup.components.map((component) => <th key={component.key}>{component.label}</th>)}</tr></thead>
              <tbody>
                {rows!.map((row) => (
                  <tr key={row.subject}>
                    <td className="font-medium">{row.subject}</td>
                    <td className="hidden text-muted sm:table-cell">{lookups.staffName(row.teacherId)}</td>
                    {setup.components.map((component) => <td key={component.key}>{cell(row[component.key], row.students)}</td>)}
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        ))}
      </div>
    </>
  );
}

// Parents: published report cards ----------------------------------------------------------------------

function ParentResults() {
  const persona = usePersona();
  const lookups = useLookups();
  const guardian = useGuardian(persona.guardianId ?? '');
  const students = useStudents({});
  const ids = persona.role === 'adult_student' ? [persona.studentId ?? ''] : guardian.data?.studentIds ?? [];
  const children = (students.data ?? []).filter((student) => ids.includes(student.id));
  const [childId, setChildId] = useState('');
  const child = children.find((candidate) => candidate.id === childId) ?? children[0];
  const cards = useReportCards(child?.id ?? '');
  if ((persona.role === 'parent' && guardian.isLoading) || students.isLoading || !lookups.ready) return <Loading />;
  const term = lookups.school!.session.terms.find((candidate) => DEMO_TODAY >= candidate.startsOn && DEMO_TODAY <= candidate.endsOn);

  return (
    <>
      <PageHeader title="Results" subtitle="Published report cards" />
      {children.length > 1 && (
        <div className="mb-6 w-full sm:w-72">
          <Select label="Child" value={child?.id ?? ''} onValueChange={setChildId} options={children.map((childOption) => ({ value: childOption.id, label: `${childOption.firstName} ${childOption.lastName}` }))} />
        </div>
      )}
      {term && (
        <p className="mb-6 rounded-lg bg-canvas px-4 py-3 text-sm text-muted">
          {term.name} {lookups.school!.session.name} report cards are published after the term ends on {formatDate(term.endsOn, { weekday: 'long', day: 'numeric', month: 'long' })}.
        </p>
      )}
      {cards.isLoading ? <Loading variant="inline" /> : (cards.data ?? []).length === 0 ? (
        <Card><EmptyState title="No report cards yet" /></Card>
      ) : (
        cards.data!.map((card) => (
          <Card key={card.id} className="mb-6">
            <CardHeader title={`${card.term}, ${card.session}`} action={<Button variant="secondary" onClick={() => window.print()}>Print</Button>} />
            <div className="p-5"><ReportCardView card={card} student={child!} schoolName={lookups.school!.name} /></div>
          </Card>
        ))
      )}
    </>
  );
}
