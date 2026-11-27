import clsx from 'clsx';
import { Award, Lightbulb } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '../components/DatePicker';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Select, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import {
  useAddObservation, useAddPortfolioItem, useCheckEligibility, useClassGroups, useDecideRecognition, useDeleteObservation, useGuardian, useNominate, useObservations, usePortfolio,
  useRecognitionCategories, useRecognitions, useRequestPortfolioConsent, useRespondPortfolioConsent, useReviseObservation, useStudents, useWithdrawObservation,
} from '../data/queries';
import type { Observation, Persona, PortfolioItem, Recognition } from '../data/types';
import { can, teacherClassIds } from '../domain/access';
import { DEMO_TODAY, formatDate } from '../domain/dates';
import { labelWarnings, OBSERVATION_CATEGORIES, wasShared } from '../domain/development';
import { usePersona, useSession } from '../session';
import { GuideLink } from './Guide';

const CONSENT: Record<PortfolioItem['consent'], { label: string; tone: Tone }> = {
  not_requested: { label: 'School record only', tone: 'neutral' },
  requested: { label: 'Waiting for parent', tone: 'warn' },
  granted: { label: 'Parent agreed to share', tone: 'ok' },
  refused: { label: 'Parent declined sharing', tone: 'neutral' },
};
const KIND_LABEL: Record<PortfolioItem['kind'], string> = { project: 'Project', certificate: 'Certificate', competition: 'Competition', activity: 'Activity' };
const REC_TONE: Record<Recognition['status'], Tone> = { suggested: 'info', nominated: 'info', awarded: 'ok', not_awarded: 'neutral' };
const REC_LABEL: Record<Recognition['status'], string> = { suggested: 'Meets criteria', nominated: 'Nominated', awarded: 'Awarded', not_awarded: 'Not this time' };

export function DevelopmentPage() {
  const persona = usePersona();
  return persona.role === 'parent' ? <ParentView persona={persona} /> : <StaffView persona={persona} />;
}

// Parents ----------------------------------------------------------------------------------------------------

function ParentView({ persona }: { persona: Persona }) {
  const lookups = useLookups();
  const guardian = useGuardian(persona.guardianId ?? '');
  const students = useStudents({});
  const observations = useObservations({ guardianId: persona.guardianId });
  const recognitions = useRecognitions({ guardianId: persona.guardianId });
  const categories = useRecognitionCategories();
  const items = usePortfolio({ guardianId: persona.guardianId });
  const respond = useRespondPortfolioConsent();
  if (guardian.isLoading || students.isLoading || observations.isLoading || recognitions.isLoading || items.isLoading || categories.isLoading || !lookups.ready) return <Loading />;
  const children = students.data!.filter((student) => guardian.data?.studentIds.includes(student.id));
  return (
    <>
      <PageHeader title="Growth and achievements" subtitle="Strengths teachers have noticed, awards and portfolio items. These describe what your child did, not who they will become." />
      <div className="space-y-8">
        {children.map((child) => {
          const childObservations = observations.data!.filter((observation) => observation.studentId === child.id);
          const childRecognitions = recognitions.data!.filter((recognition) => recognition.studentId === child.id);
          const childPortfolioItems = items.data!.filter((item) => item.studentId === child.id);
          return (
            <section key={child.id}>
              <h2 className="mb-3 font-semibold">{child.firstName} <span className="font-normal text-muted">· {lookups.className(child.classGroupId)}</span></h2>
              <div className="grid items-start gap-4 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader title="Noticed by teachers" />
                  {childObservations.length === 0 ? <EmptyState title="Nothing shared yet" /> : (
                    <ul className="divide-y divide-line">
                      {childObservations.map((observation) => (
                        <li key={observation.id} className="space-y-1 px-5 py-3 text-sm">
                          <p className="flex flex-wrap items-center gap-2"><Badge tone="brand">{observation.category}</Badge><span className="text-muted">{formatDate(observation.date)} · {lookups.staffName(observation.authorId)}{observation.context ? ` · ${observation.context}` : ''}</span></p>
                          <p>{observation.description}</p>
                          {observation.nextStep && <p className="text-muted"><span className="font-medium text-ink">Next step:</span> {observation.nextStep}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <div className="space-y-4">
                  <Card>
                    <CardHeader title="Awards" />
                    {childRecognitions.length === 0 ? <EmptyState title="No awards yet" /> : (
                      <ul className="divide-y divide-line">{childRecognitions.map((recognition) => <li key={recognition.id} className="flex gap-2 px-5 py-3 text-sm"><Award className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden /><span><span className="font-medium">{categories.data!.find((category) => category.id === recognition.categoryId)?.name}</span><span className="block text-muted">{recognition.term} · {recognition.reason}</span></span></li>)}</ul>
                    )}
                  </Card>
                  <Card>
                    <CardHeader title="Portfolio" subtitle="Nothing is shared outside the school without your agreement" />
                    {childPortfolioItems.length === 0 ? <EmptyState title="No items yet" /> : (
                      <ul className="divide-y divide-line">
                        {childPortfolioItems.map((item) => (
                          <li key={item.id} className="space-y-1.5 px-5 py-3 text-sm">
                            <p className="font-medium">{item.title}</p>
                            <p className="text-muted">{KIND_LABEL[item.kind]} · {formatDate(item.date)}</p>
                            {item.consent === 'requested' ? (
                              <div className="space-y-2 rounded-lg bg-amber-50 p-3">
                                <p>The school would like to include this in {child.firstName}’s shareable portfolio (for example, for a new school or a competition nomination). May it be shared?</p>
                                <div className="flex gap-2">
                                  <Button busy={respond.isPending} onClick={() => respond.mutate({ id: item.id, by: { guardianId: persona.guardianId }, grant: true })}>Yes, it may be shared</Button>
                                  <Button variant="secondary" busy={respond.isPending} onClick={() => respond.mutate({ id: item.id, by: { guardianId: persona.guardianId }, grant: false })}>No</Button>
                                </div>
                              </div>
                            ) : <Badge tone={CONSENT[item.consent].tone}>{CONSENT[item.consent].label}</Badge>}
                          </li>
                        ))}
                      </ul>
                    )}
                    <ErrorNote error={respond.error} />
                  </Card>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}

// Staff ---------------------------------------------------------------------------------------------------------

type Tab = 'observations' | 'recognition' | 'portfolio';

function StaffView({ persona }: { persona: Persona }) {
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const leader = can(persona, 'recognition.decide');
  // Heads, deputies and counsellors observe any child on campus; teachers only the classes they teach.
  const observesAll = can(persona, 'observation.record_any');
  const classes = useClassGroups(scope);
  const mine = teacherClassIds(persona);
  const [tab, setTab] = useState<Tab>('observations');
  const [classId, setClassId] = useState('');
  const [studentId, setStudentId] = useState('');
  const options = (classes.data ?? []).filter((classGroup) => leader || observesAll || mine.includes(classGroup.id));
  const selectedClass = options.find((option) => option.id === classId) ?? options[0];
  const students = useStudents({ classGroupId: selectedClass?.id ?? '' });
  if (classes.isLoading || students.isLoading) return <Loading />;
  const pupil = students.data?.find((student) => student.id === studentId) ?? students.data?.[0];
  const mayWrite = !!selectedClass && (observesAll || mine.includes(selectedClass.id));

  const picker = (
    <div className="mb-6 flex flex-wrap gap-3">
      <div className="w-60"><Select label="Class" value={selectedClass?.id ?? ''} onValueChange={(value) => { setClassId(value); setStudentId(''); }} options={options.map((option) => ({ value: option.id, label: option.displayName }))} /></div>
      <div className="w-60"><Select label="Student" value={pupil?.id ?? ''} onValueChange={setStudentId} options={(students.data ?? []).map((student) => ({ value: student.id, label: `${student.firstName} ${student.lastName}` }))} /></div>
    </div>
  );

  return (
    <>
      <PageHeader title="Student development" subtitle="Strengths and needs beyond test scores. Observations describe what a child did; they are revisable and never a label or a prediction." actions={<GuideLink topic={tab === 'observations' ? 'observations' : tab} />} />
      <div role="tablist" aria-label="Development sections" className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
        {([['observations', 'Observations'], ['recognition', 'Recognition'], ['portfolio', 'Portfolio']] as const).map(([tabKey, label]) => (
          <button key={tabKey} role="tab" aria-selected={tab === tabKey} onClick={() => setTab(tabKey)} className={clsx('min-h-10 shrink-0 rounded-lg px-4 text-sm font-medium', tab === tabKey ? 'bg-brand-700 text-white' : 'hover:bg-canvas')}>{label}</button>
        ))}
      </div>
      {tab !== 'recognition' && picker}
      {tab === 'observations' && pupil && <ObservationsTab persona={persona} studentId={pupil.id} name={pupil.firstName} mayWrite={mayWrite} />}
      {tab === 'portfolio' && pupil && <PortfolioTab persona={persona} studentId={pupil.id} name={pupil.firstName} mayWrite={mayWrite} />}
      {tab === 'recognition' && <RecognitionTab persona={persona} scope={scope} leader={leader} />}
    </>
  );
}

function ObservationsTab({ persona, studentId, name, mayWrite }: { persona: Persona; studentId: string; name: string; mayWrite: boolean }) {
  const lookups = useLookups();
  const observations = useObservations({ studentId });
  const add = useAddObservation();
  const blank = { category: OBSERVATION_CATEGORIES[0]!, context: '', description: '', nextStep: '', visibility: 'staff' as Observation['visibility'] };
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<Observation | null>(null);
  const [removing, setRemoving] = useState<Observation | null>(null);
  const mayWithdraw = can(persona, 'observation.withdraw');
  const warnings = labelWarnings(`${form.description} ${form.nextStep}`);
  const by = persona.staffId ?? persona.id;
  if (observations.isLoading) return <Loading variant="inline" />;
  // Withdrawn observations stay in the record; only those who may withdraw see them.
  const list = observations.data!.filter((observation) => !observation.withdrawn || mayWithdraw);
  return (
    <div className={clsx('grid gap-6', mayWrite && 'lg:grid-cols-5')}>
      <Card className="lg:col-span-3">
        <CardHeader title={`${name}’s observations`} subtitle={`${list.filter((observation) => !observation.withdrawn).length} recorded`} />
        {list.length === 0 ? <EmptyState title="None yet" /> : (
          <ul className="divide-y divide-line">
            {list.map((observation) => (
              <li key={observation.id} className={clsx('space-y-1.5 px-5 py-3 text-sm', observation.withdrawn && 'opacity-60')}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand">{observation.category}</Badge>
                    {observation.withdrawn ? <Badge tone="bad">Withdrawn</Badge> : <Badge tone={observation.visibility === 'parents' ? 'ok' : 'neutral'}>{observation.visibility === 'parents' ? 'Shared with parents' : 'Staff only'}</Badge>}
                  </span>
                  {!observation.withdrawn && (
                    <span className="flex gap-1">
                      {mayWrite && <Button variant="ghost" onClick={() => setEditing(observation)}>Update</Button>}
                      {wasShared(observation) ? (
                        mayWithdraw && <Button variant="ghost" onClick={() => setRemoving(observation)}>Withdraw</Button>
                      ) : (
                        (observation.authorId === by || mayWithdraw) && <Button variant="ghost" onClick={() => setRemoving(observation)}>Delete</Button>
                      )}
                    </span>
                  )}
                </div>
                {observation.withdrawn && <p className="text-xs text-bad">Withdrawn by {lookups.staffName(observation.withdrawn.by)} on {formatDate(observation.withdrawn.at)}: {observation.withdrawn.reason}</p>}
                <p className="text-muted">{formatDate(observation.date)} · {lookups.staffName(observation.authorId)}{observation.context ? ` · ${observation.context}` : ''}</p>
                <p>{observation.description}</p>
                {observation.nextStep && <p className="text-muted"><span className="font-medium text-ink">Next step:</span> {observation.nextStep}</p>}
                {observation.revisions.length > 0 && (
                  <details className="text-xs text-muted">
                    <summary className="cursor-pointer">Earlier versions ({observation.revisions.length})</summary>
                    <ol className="mt-1 space-y-1 border-l border-line pl-3">{observation.revisions.map((revision, index) => <li key={index}>{formatDate(revision.at, { day: 'numeric', month: 'short' })} · {lookups.staffName(revision.by)}: “{revision.description}”</li>)}</ol>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {mayWrite && <Card className="space-y-4 p-5 lg:col-span-2">
        <h2 className="font-semibold">New observation</h2>
        <Field label="Category">{(id) => <Select id={id} value={form.category} onValueChange={(value) => setForm((previous) => ({ ...previous, category: value }))} options={OBSERVATION_CATEGORIES.map((category) => ({ value: category, label: category }))} />}</Field>
        <Field label="Context or activity" hint="e.g. Sports day relay, Science project week">{(id) => <Input id={id} value={form.context} onChange={(event) => setForm((previous) => ({ ...previous, context: event.target.value }))} />}</Field>
        <Field label="What you saw" hint="Describe what the child did, with evidence.">{(id) => <Textarea id={id} rows={3} value={form.description} onChange={(event) => setForm((previous) => ({ ...previous, description: event.target.value }))} />}</Field>
        <Field label="Suggested next step">{(id) => <Input id={id} value={form.nextStep} onChange={(event) => setForm((previous) => ({ ...previous, nextStep: event.target.value }))} />}</Field>
        <Field label="Who can see it">{(id) => <Select id={id} value={form.visibility} onValueChange={(value) => setForm((previous) => ({ ...previous, visibility: value as Observation['visibility'] }))} options={[{ value: 'staff', label: 'Staff only' }, { value: 'parents', label: 'Also the child’s parents' }]} />}</Field>
        {warnings.length > 0 && <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900"><Lightbulb className="size-4 shrink-0" aria-hidden />Consider rewording “{warnings.join('”, “')}”: describe what happened rather than labelling the child.</p>}
        <ErrorNote error={add.error} />
        <Button className="w-full" busy={add.isPending} onClick={() => add.mutate({ input: { ...form, studentId }, authorId: by }, { onSuccess: () => setForm(blank) })}>Save observation</Button>
      </Card>}
      {editing && <ReviseModal observation={editing} by={by} onClose={() => setEditing(null)} />}
      {removing && <RemoveObservationModal observation={removing} by={by} onClose={() => setRemoving(null)} />}
    </div>
  );
}

/** Delete while parents have never seen it; once shared, a head withdraws it with a reason instead. */
function RemoveObservationModal({ observation, by, onClose }: { observation: Observation; by: string; onClose: () => void }) {
  const deleteObservation = useDeleteObservation();
  const withdraw = useWithdrawObservation();
  const [reason, setReason] = useState('');
  const shared = wasShared(observation);
  return (
    <Modal
      open
      title={shared ? 'Withdraw observation' : 'Delete observation'}
      onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        {shared
          ? <Button variant="danger" busy={withdraw.isPending} onClick={() => withdraw.mutate({ id: observation.id, by, reason }, { onSuccess: onClose })}>Withdraw</Button>
          : <Button variant="danger" busy={deleteObservation.isPending} onClick={() => deleteObservation.mutate({ id: observation.id, by }, { onSuccess: onClose })}>Delete</Button>}
      </>}
    >
      <p className="rounded-lg bg-canvas px-3 py-2 text-sm">“{observation.description}”</p>
      {shared ? (
        <>
          <p className="text-sm text-muted">Parents have been able to see this, so it is not erased. Withdrawing hides it from parents and staff; it stays in the school record with your reason.</p>
          <Field label="Why it is being withdrawn">{(id) => <Textarea id={id} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />}</Field>
        </>
      ) : (
        <p className="text-sm text-muted">This has only been seen by staff. Deleting removes it and its earlier versions permanently.</p>
      )}
      <ErrorNote error={deleteObservation.error ?? withdraw.error} />
    </Modal>
  );
}

function ReviseModal({ observation, by, onClose }: { observation: Observation; by: string; onClose: () => void }) {
  const revise = useReviseObservation();
  const [form, setForm] = useState({ description: observation.description, nextStep: observation.nextStep, visibility: observation.visibility });
  return (
    <Modal open title="Update observation" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={revise.isPending} onClick={() => revise.mutate({ id: observation.id, patch: form, by }, { onSuccess: onClose })}>Save update</Button></>}>
      <p className="text-sm text-muted">Children change. The earlier wording is kept in the history.</p>
      <Field label="What you saw">{(id) => <Textarea id={id} rows={4} value={form.description} onChange={(event) => setForm((previous) => ({ ...previous, description: event.target.value }))} />}</Field>
      <Field label="Suggested next step">{(id) => <Input id={id} value={form.nextStep} onChange={(event) => setForm((previous) => ({ ...previous, nextStep: event.target.value }))} />}</Field>
      <Field label="Who can see it">{(id) => <Select id={id} value={form.visibility} onValueChange={(value) => setForm((previous) => ({ ...previous, visibility: value as Observation['visibility'] }))} options={[{ value: 'staff', label: 'Staff only' }, { value: 'parents', label: 'Also the child’s parents' }]} />}</Field>
      <ErrorNote error={revise.error} />
    </Modal>
  );
}

function PortfolioTab({ persona, studentId, name, mayWrite }: { persona: Persona; studentId: string; name: string; mayWrite: boolean }) {
  const lookups = useLookups();
  const items = usePortfolio({ studentId });
  const add = useAddPortfolioItem();
  const ask = useRequestPortfolioConsent();
  const blank = { kind: 'project' as PortfolioItem['kind'], title: '', description: '', date: DEMO_TODAY };
  const [form, setForm] = useState(blank);
  if (items.isLoading) return <Loading variant="inline" />;
  return (
    <div className={clsx('grid gap-6', mayWrite && 'lg:grid-cols-5')}>
      <Card className="lg:col-span-3">
        <CardHeader title={`${name}’s portfolio`} subtitle="Verified by staff. Sharing outside the school needs a parent’s agreement." />
        {items.data!.length === 0 ? <EmptyState title="No items yet" /> : (
          <ul className="divide-y divide-line">
            {items.data!.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm">
                <div>
                  <p className="font-medium">{item.title}</p>
                  <p className="text-muted">{KIND_LABEL[item.kind]} · {formatDate(item.date)} · verified by {lookups.staffName(item.verifiedBy)}</p>
                  {item.description && <p className="mt-1">{item.description}</p>}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge tone={CONSENT[item.consent].tone}>{CONSENT[item.consent].label}</Badge>
                  {(item.consent === 'not_requested' || item.consent === 'refused') && <Button variant="ghost" busy={ask.isPending} onClick={() => ask.mutate(item.id)}>Ask parent to share</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <ErrorNote error={ask.error} />
      </Card>
      {mayWrite && <Card className="space-y-4 p-5 lg:col-span-2">
        <h2 className="font-semibold">Add an item</h2>
        <Field label="Type">{(id) => <Select id={id} value={form.kind} onValueChange={(value) => setForm((previous) => ({ ...previous, kind: value as PortfolioItem['kind'] }))} options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))} />}</Field>
        <Field label="Title">{(id) => <Input id={id} value={form.title} onChange={(event) => setForm((previous) => ({ ...previous, title: event.target.value }))} />}</Field>
        <Field label="Description">{(id) => <Textarea id={id} rows={2} value={form.description} onChange={(event) => setForm((previous) => ({ ...previous, description: event.target.value }))} />}</Field>
        <Field label="Date">{(id) => <DatePicker id={id} value={form.date} onChange={(value) => setForm((previous) => ({ ...previous, date: value }))} max={DEMO_TODAY} />}</Field>
        <ErrorNote error={add.error} />
        <Button className="w-full" busy={add.isPending} onClick={() => add.mutate({ input: { ...form, studentId }, by: persona.staffId ?? persona.id }, { onSuccess: () => setForm(blank) })}>Add to portfolio</Button>
      </Card>}
    </div>
  );
}

function RecognitionTab({ persona, scope, leader }: { persona: Persona; scope: string | null; leader: boolean }) {
  const lookups = useLookups();
  const categories = useRecognitionCategories();
  const recognitions = useRecognitions({ campusId: scope });
  const students = useStudents({ campusId: scope });
  const check = useCheckEligibility();
  const decide = useDecideRecognition();
  const nominate = useNominate();
  const mine = teacherClassIds(persona);
  const [deciding, setDeciding] = useState<Recognition | null>(null);
  const [nomination, setNomination] = useState({ studentId: '', categoryId: 'rc-leadership', reason: '' });
  const [found, setFound] = useState<string | null>(null);
  const by = persona.staffId ?? persona.id;
  if (categories.isLoading || recognitions.isLoading || students.isLoading || !lookups.ready) return <Loading />;
  const name = (id: string) => { const student = students.data!.find((candidate) => candidate.id === id); return student ? `${student.firstName} ${student.lastName}` : 'Student'; };
  const findCategory = (id: string) => categories.data!.find((category) => category.id === id);
  const pending = recognitions.data!.filter((recognition) => recognition.status === 'suggested' || recognition.status === 'nominated');
  const decided = recognitions.data!.filter((recognition) => recognition.status === 'awarded' || recognition.status === 'not_awarded');
  const myPupils = students.data!.filter((student) => leader || mine.includes(student.classGroupId));
  const nominee = myPupils.find((myPupil) => myPupil.id === nomination.studentId) ?? myPupils[0];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Award categories" subtitle="Criteria are published and applied the same way to every child. A person always makes the final decision. Awards are private to the child’s family unless the category is school-wide." />
        <ul className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
          {categories.data!.map((category) => (
            <li key={category.id} className="space-y-2 rounded-lg border border-line p-4 text-sm">
              <p className="flex items-center justify-between gap-2 font-medium">{category.name}<Badge tone={category.kind === 'rule' ? 'info' : 'brand'}>{category.kind === 'rule' ? 'Criteria' : 'Nomination'}</Badge></p>
              <p className="text-muted">{category.description}</p>
              <p className="text-xs text-muted">{category.visibility === 'school' ? 'Celebrated school-wide' : 'Private to the family'}</p>
              {leader && category.kind === 'rule' && <Button variant="secondary" busy={check.isPending} onClick={() => check.mutate({ categoryId: category.id, campusId: scope, by }, { onSuccess: (qualifyingCount) => setFound(`${category.name}: ${qualifyingCount} new ${qualifyingCount === 1 ? 'child meets' : 'children meet'} the criteria.`) })}>Check who qualifies</Button>}
            </li>
          ))}
        </ul>
        {found && <p role="status" className="border-t border-line px-5 py-2 text-sm text-ok">{found}</p>}
        <ErrorNote error={check.error} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title={leader ? 'Waiting for your decision' : 'Proposed this term'} subtitle={`${pending.length} proposed`} />
          {pending.length === 0 ? <EmptyState title="Nothing waiting" /> : (
            <ul className="divide-y divide-line">
              {pending.slice(0, 40).map((recognition) => (
                <li key={recognition.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{name(recognition.studentId)} · {findCategory(recognition.categoryId)?.name}</p>
                    <p className="text-muted">{recognition.reason} · {recognition.status === 'nominated' ? `nominated by ${lookups.staffName(recognition.proposedBy)}` : 'meets the criteria'}</p>
                  </div>
                  {leader ? <Button variant="secondary" onClick={() => setDeciding(recognition)}>Decide</Button> : <Badge tone={REC_TONE[recognition.status]}>{REC_LABEL[recognition.status]}</Badge>}
                </li>
              ))}
            </ul>
          )}
          {pending.length > 40 && <p className="border-t border-line px-5 py-2 text-xs text-muted">Showing 40 of {pending.length}.</p>}
        </Card>
        <Card className="space-y-4 p-5 lg:col-span-2 h-fit pb-10">
          <h2 className="font-semibold">Nominate a child</h2>
          <Field label="Student">{(id) => <Select id={id} value={nominee?.id ?? ''} onValueChange={(value) => setNomination((previous) => ({ ...previous, studentId: value }))} options={myPupils.map((myPupil) => ({ value: myPupil.id, label: `${myPupil.firstName} ${myPupil.lastName} · ${lookups.className(myPupil.classGroupId).split(' – ')[0]}` }))} />}</Field>
          <Field label="Award">{(id) => <Select id={id} value={nomination.categoryId} onValueChange={(value) => setNomination((previous) => ({ ...previous, categoryId: value }))} options={categories.data!.filter((category) => category.kind === 'nomination').map((category) => ({ value: category.id, label: category.name }))} />}</Field>
          <Field label="What did they do?">{(id) => <Textarea id={id} rows={3} value={nomination.reason} onChange={(event) => setNomination((previous) => ({ ...previous, reason: event.target.value }))} />}</Field>
          <ErrorNote error={nominate.error} />
          <Button className="w-full" disabled={!nominee} busy={nominate.isPending} onClick={() => nominate.mutate({ studentId: nominee!.id, categoryId: nomination.categoryId, reason: nomination.reason, by }, { onSuccess: () => setNomination((previous) => ({ ...previous, reason: '' })) })}>Nominate</Button>
        </Card>
      </div>

      <Card>
        <CardHeader title="Decided" />
        {decided.length === 0 ? <EmptyState title="No decisions yet" /> : (
          <ul className="divide-y divide-line">
            {decided.map((recognition) => (
              <li key={recognition.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <span><span className="font-medium">{name(recognition.studentId)}</span> · {findCategory(recognition.categoryId)?.name} <span className="text-muted">· {recognition.term}{recognition.note ? ` · ${recognition.note}` : ''}</span></span>
                <Badge tone={REC_TONE[recognition.status]}>{REC_LABEL[recognition.status]}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {deciding && <DecideModal recognition={deciding} title={`${name(deciding.studentId)} · ${findCategory(deciding.categoryId)?.name}`} by={by} onClose={() => setDeciding(null)} />}
    </div>
  );
}

function DecideModal({ recognition, title, by, onClose }: { recognition: Recognition; title: string; by: string; onClose: () => void }) {
  const decide = useDecideRecognition();
  const [note, setNote] = useState('');
  return (
    <Modal open title={title} onClose={onClose} footer={<><Button variant="secondary" busy={decide.isPending} onClick={() => decide.mutate({ id: recognition.id, award: false, note, by }, { onSuccess: onClose })}>Not this time</Button><Button busy={decide.isPending} onClick={() => decide.mutate({ id: recognition.id, award: true, note, by }, { onSuccess: onClose })}>Give the award</Button></>}>
      <p className="text-sm"><span className="font-medium">Why proposed:</span> {recognition.reason}</p>
      <Field label="Note" hint="Required if not giving the award, so decisions stay consistent.">{(id) => <Textarea id={id} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      <ErrorNote error={decide.error} />
    </Modal>
  );
}
