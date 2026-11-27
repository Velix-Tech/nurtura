import clsx from 'clsx';
import { Pencil, Plus } from 'lucide-react';
import { type ChangeEvent, useState } from 'react';
import { RichText } from '../../components/RichText';
import { RichTextInput } from '../../components/RichTextInput';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Input, LabeledSelect, Loading, Modal, Select, type Tone } from '../../components/ui';
import type { QuestionInput } from '../../data/api';
import { useAddQuestion, useClassGroups, useQuestionBank, useUpdateQuestion } from '../../data/queries';
import type { ExamQuestionKind, Persona, Question } from '../../data/types';
import { can } from '../../domain/access';
import { blankCount } from '../../domain/cbt';
import { LEVEL_LADDER } from '../../domain/curriculum';

const KIND_LABEL: Record<ExamQuestionKind, string> = { objective: 'Objective', gap: 'Fill in the gap', theory: 'Theory' };
const KIND_TONE: Record<ExamQuestionKind, Tone> = { objective: 'brand', gap: 'info', theory: 'warn' };
const LETTERS = 'ABCDE';
const MAX_IMAGE_BYTES = 500 * 1024;
const sorted = (values: Iterable<string>) => [...new Set(values)].sort((first, second) => first.localeCompare(second));
const asOptions = (values: string[]) => values.map((value) => ({ value, label: value }));

/** Question bank tab: list, add and edit objective, gap and theory questions. */
export function QuestionBank({ persona }: { persona: Persona }) {
  const staffId = persona.staffId ?? persona.id;
  const bank = useQuestionBank(staffId);
  const classGroups = useClassGroups();
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');
  // null = closed; 'new' = adding; a question = editing it.
  const [editing, setEditing] = useState<Question | 'new' | null>(null);
  if (bank.isLoading || classGroups.isLoading) return <Loading variant="inline" />;
  if (bank.error) return <ErrorNote error={bank.error} />;

  const questions = bank.data ?? [];
  const approver = can(persona, 'exam.approve');
  const taughtSubjects = (persona.teaches ?? []).flatMap((assignment) => (assignment.subject ? [assignment.subject] : []));
  const schoolSubjects = sorted((classGroups.data ?? []).flatMap((classGroup) => classGroup.subjects));
  const levelsInUse = new Set((classGroups.data ?? []).map((classGroup) => classGroup.level));
  const formSubjects = approver || taughtSubjects.length === 0 ? schoolSubjects : sorted(taughtSubjects);
  const formLevels = LEVEL_LADDER.filter((level) => levelsInUse.has(level));
  const filterSubjects = sorted([...questions.map((question) => question.subject), ...taughtSubjects]);
  const filterLevels = LEVEL_LADDER.filter((level) => questions.some((question) => question.level === level));
  const shown = questions.filter((question) =>
    (subjectFilter === 'all' || question.subject === subjectFilter) && (levelFilter === 'all' || question.level === levelFilter) && (kindFilter === 'all' || question.kind === kindFilter));

  return (
    <Card>
      <CardHeader
        title="Question bank"
        subtitle={`${shown.length} of ${questions.length} question${questions.length === 1 ? '' : 's'}`}
        action={can(persona, 'exam.author') && <Button onClick={() => setEditing('new')}><Plus className="size-4" aria-hidden />Add question</Button>}
      />
      <div className="space-y-4 px-5 py-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <LabeledSelect caption="Subject" value={subjectFilter} onValueChange={setSubjectFilter} options={[{ value: 'all', label: 'All subjects' }, ...asOptions(filterSubjects)]} />
          <LabeledSelect caption="Level" value={levelFilter} onValueChange={setLevelFilter} options={[{ value: 'all', label: 'All levels' }, ...asOptions(filterLevels)]} />
          <LabeledSelect caption="Kind" value={kindFilter} onValueChange={setKindFilter} options={[{ value: 'all', label: 'All kinds' }, ...Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
        <p className="rounded-lg border border-dashed border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Answers and marking guides show here for authors and approvers only. They never reach a candidate’s screen.
        </p>
        {shown.length === 0 ? <EmptyState title="No questions match">Change the filters, or add a question.</EmptyState> : (
          <ol className="space-y-3">
            {shown.map((question, index) => (
              <QuestionCard key={question.id} number={index + 1} question={question} onEdit={question.authorId === staffId || approver ? () => setEditing(question) : undefined} />
            ))}
          </ol>
        )}
      </div>
      {editing && (
        <QuestionForm
          key={editing === 'new' ? 'new' : editing.id}
          question={editing === 'new' ? undefined : editing}
          defaults={{ subject: subjectFilter === 'all' ? (formSubjects.length === 1 ? formSubjects[0]! : '') : subjectFilter, level: levelFilter === 'all' ? '' : levelFilter }}
          subjects={formSubjects}
          levels={formLevels}
          staffId={staffId}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}

function QuestionCard({ number, question, onEdit }: { number: number; question: Question; onEdit?: () => void }) {
  return (
    <li className="rounded-lg border border-line p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Q{number}</span>
        <Badge tone={KIND_TONE[question.kind]}>{KIND_LABEL[question.kind]}</Badge>
        <span className="text-muted">{question.marks} mark{question.marks === 1 ? '' : 's'} · {question.subject} · {question.level} · {question.topic}</span>
        {onEdit && <Button variant="ghost" className="ml-auto min-h-8 px-2" onClick={onEdit} aria-label={`Edit question ${number}`}><Pencil className="size-4" aria-hidden />Edit</Button>}
      </div>
      <p className="mt-2 break-words"><RichText source={question.stem} /></p>
      {question.image && <img src={question.image} alt={`Figure for question ${number}`} className="mt-2 max-h-40 max-w-full rounded border border-line" />}
      {question.kind === 'objective' && (
        <ul className="mt-2 space-y-1 text-sm">
          {question.options.map((option, optionIndex) => (
            <li key={optionIndex} className={clsx('rounded px-2 py-1', optionIndex === question.answer && 'bg-green-50 font-medium text-ok')}>
              {LETTERS[optionIndex]}. <RichText source={option} />{optionIndex === question.answer && <span className="sr-only"> (correct)</span>}
            </li>
          ))}
        </ul>
      )}
      {question.kind === 'gap' && (
        <ul className="mt-2 space-y-1 text-sm">
          {(question.gapAnswers ?? []).map((accepted, blankIndex) => (
            <li key={blankIndex}><span className="text-muted">Blank {blankIndex + 1}:</span> <span className="font-medium text-ok">{accepted.join(' / ')}</span></li>
          ))}
        </ul>
      )}
      {question.kind === 'theory' && question.markingGuide && (
        <p className="mt-2 text-sm"><span className="text-muted">Marking guide:</span> <RichText source={question.markingGuide} /></p>
      )}
      {question.explanation && <p className="mt-2 text-sm text-muted">Explanation: <RichText source={question.explanation} /></p>}
    </li>
  );
}

function QuestionForm({ question, defaults, subjects, levels, staffId, onClose }: {
  question?: Question;
  defaults: { subject: string; level: string };
  subjects: string[];
  levels: string[];
  staffId: string;
  onClose: () => void;
}) {
  const add = useAddQuestion();
  const update = useUpdateQuestion();
  const mutation = question ? update : add;
  const [kind, setKind] = useState<ExamQuestionKind>(question?.kind ?? 'objective');
  const [subject, setSubject] = useState(question?.subject ?? defaults.subject);
  const [level, setLevel] = useState(question?.level ?? defaults.level);
  const [topic, setTopic] = useState(question?.topic ?? '');
  const [stem, setStem] = useState(question?.stem ?? '');
  const [image, setImage] = useState(question?.image);
  const [imageError, setImageError] = useState('');
  const [options, setOptions] = useState(question?.options.length ? question.options : ['', '', '', '']);
  const [answer, setAnswer] = useState(question?.answer === undefined ? '' : String(question.answer));
  const [gapTexts, setGapTexts] = useState((question?.gapAnswers ?? []).map((accepted) => accepted.join(' / ')));
  const [marks, setMarks] = useState(String(question?.kind === 'theory' ? question.marks : 5));
  const [markingGuide, setMarkingGuide] = useState(question?.markingGuide ?? '');
  const [explanation, setExplanation] = useState(question?.explanation ?? '');
  const blanks = blankCount(stem);
  // A subject or level outside the lists (e.g. an approver editing an old question) stays selectable.
  const subjectChoices = sorted([...subjects, ...(subject ? [subject] : [])]);
  const levelChoices = level && !levels.includes(level) ? [...levels, level] : levels;

  const pickImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so picking the same file again still fires
    if (!file) return;
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) return setImageError('Choose a PNG, JPEG, GIF or WebP image.');
    if (file.size > MAX_IMAGE_BYTES) return setImageError(`That picture is ${Math.ceil(file.size / 1024)} KB. Use one under 500 KB (crop or resize it first).`);
    const reader = new FileReader();
    reader.onload = () => { setImage(String(reader.result)); setImageError(''); };
    reader.onerror = () => setImageError('That picture could not be read. Try another file.');
    reader.readAsDataURL(file);
  };

  const setOptionCount = (count: number) => {
    setOptions(count === 5 ? [...options, ''] : options.slice(0, 4));
    if (count === 4 && answer === '4') setAnswer('');
  };

  const save = () => {
    const input: QuestionInput = {
      kind, subject, level, topic, stem, image, explanation,
      options: kind === 'objective' ? options : [],
      ...(kind === 'objective' && { answer: answer === '' ? undefined : Number(answer) }),
      ...(kind === 'gap' && { gapAnswers: Array.from({ length: blanks }, (_, blankIndex) => (gapTexts[blankIndex] ?? '').split('/').map((accepted) => accepted.trim()).filter(Boolean)) }),
      ...(kind === 'theory' && { marks: Number(marks), markingGuide }),
    };
    if (question) update.mutate({ id: question.id, input, actorId: staffId }, { onSuccess: onClose });
    else add.mutate({ input, authorId: staffId }, { onSuccess: onClose });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={question ? 'Edit question' : 'Add a question'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={mutation.isPending} onClick={save}>{question ? 'Save changes' : 'Add question'}</Button></>}
    >
      <Field label="Kind of question">
        {(id) => <Select id={id} value={kind} onValueChange={(value) => setKind(value as ExamQuestionKind)} options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Subject">{(id) => <Select id={id} value={subject} onValueChange={setSubject} placeholder="Choose" options={asOptions(subjectChoices)} />}</Field>
        <Field label="Class level">{(id) => <Select id={id} value={level} onValueChange={setLevel} placeholder="Choose" options={asOptions(levelChoices)} />}</Field>
        <Field label="Topic">{(id) => <Input id={id} value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="e.g. Fractions" />}</Field>
      </div>
      <Field label="Question" hint={kind === 'gap' ? 'Type three underscores ___ for each blank.' : undefined}>
        {(id) => <RichTextInput id={id} label="Question" value={stem} onChange={setStem} rows={3} placeholder={kind === 'gap' ? 'A noun is the name of a person, ___, animal or ___.' : 'Write the question'} />}
      </Field>
      <div className="space-y-2">
        <Field label="Picture (optional)" hint="PNG, JPEG, GIF or WebP, under 500 KB." error={imageError || undefined}>
          {(id) => <input id={id} type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={pickImage} className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium" />}
        </Field>
        {image && (
          <div className="flex flex-wrap items-end gap-3">
            <img src={image} alt="Picture for this question" className="max-h-32 max-w-full rounded border border-line" />
            <Button variant="secondary" onClick={() => setImage(undefined)}>Remove picture</Button>
          </div>
        )}
      </div>

      {kind === 'objective' && (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Options</legend>
          {options.map((option, optionIndex) => (
            <Field key={optionIndex} label={`Option ${LETTERS[optionIndex]}`}>
              {(id) => <RichTextInput id={id} label={`Option ${LETTERS[optionIndex]}`} rows={1} value={option} onChange={(value) => setOptions(options.map((existing, existingIndex) => (existingIndex === optionIndex ? value : existing)))} />}
            </Field>
          ))}
          <div className="flex flex-wrap items-end gap-3">
            <Button variant="secondary" onClick={() => setOptionCount(options.length === 5 ? 4 : 5)}>{options.length === 5 ? 'Remove option E' : 'Add option E'}</Button>
            <Field label="Correct option">
              {(id) => <Select id={id} className="w-40" value={answer} onValueChange={setAnswer} placeholder="Choose" options={options.map((_, optionIndex) => ({ value: String(optionIndex), label: `Option ${LETTERS[optionIndex]}` }))} />}
            </Field>
          </div>
        </fieldset>
      )}

      {kind === 'gap' && (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Accepted answers</legend>
          <p className={clsx('text-sm', blanks ? 'text-muted' : 'text-warn')} aria-live="polite">
            {blanks ? `${blanks} blank${blanks === 1 ? '' : 's'} found, worth ${blanks} mark${blanks === 1 ? '' : 's'}.` : 'No blanks found yet. Type ___ in the question where each answer goes.'} Separate other accepted answers with “/”. Case, spaces and a final full stop don’t matter.
          </p>
          {Array.from({ length: blanks }, (_, blankIndex) => (
            <Field key={blankIndex} label={`Blank ${blankIndex + 1}`}>
              {(id) => <Input id={id} value={gapTexts[blankIndex] ?? ''} placeholder="e.g. newton / N" onChange={(event) => setGapTexts(Array.from({ length: Math.max(gapTexts.length, blankIndex + 1) }, (_, textIndex) => (textIndex === blankIndex ? event.target.value : gapTexts[textIndex] ?? '')))} />}
            </Field>
          ))}
        </fieldset>
      )}

      {kind === 'theory' && (
        <>
          <Field label="Marks" hint="Between 1 and 50.">
            {(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={50} className="w-28" value={marks} onChange={(event) => setMarks(event.target.value)} />}
          </Field>
          <Field label="Marking guide (optional)">
            {(id) => <RichTextInput id={id} label="Marking guide" value={markingGuide} onChange={setMarkingGuide} rows={3} placeholder="What the marker looks for, and how marks are shared" />}
          </Field>
        </>
      )}

      <Field label="Explanation (shown in review if the paper allows)">
        {(id) => <RichTextInput id={id} label="Explanation" value={explanation} onChange={setExplanation} rows={2} />}
      </Field>
      <ErrorNote error={mutation.error} />
    </Modal>
  );
}
