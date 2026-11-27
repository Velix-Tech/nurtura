import clsx from 'clsx';
import { Wand2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Select } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useClassGroups, useGenerateTimetable, useGuardian, useSetTimetableSlot, useTimetableRules, useStaff, useStudent, useStudents, useTeaching, useTimetable } from '../data/queries';
import type { ClassGroup, Persona, SectionName, TimetableSlot } from '../data/types';
import { can, teacherClassIds } from '../domain/access';
import { DAY_NAMES } from '../domain/communication';
import { DEMO_TODAY } from '../domain/dates';
import { lessonsFor, SCHOOL_DAY, SCHOOL_DAYS, teacherFor, type TimetableRules, WEEKLY_PERIODS, weeklyPeriods } from '../domain/timetable';
import { usePersona, useSession } from '../session';
import { GuideLink } from './Guide';

const todayDay = new Date(`${DEMO_TODAY}T12:00:00Z`).getUTCDay() || 7;

export function TimetablePage() {
  const persona = usePersona();
  const intro = 'Eight 40-minute lessons a day, Monday to Friday, with a short break and lunch.';
  if (persona.role === 'parent') return <ParentTimetable persona={persona} intro={intro} />;
  if (persona.role === 'adult_student') return <StudentTimetable studentId={persona.studentId!} intro={intro} />;
  return <StaffTimetable persona={persona} intro={intro} />;
}

function ParentTimetable({ persona, intro }: { persona: Persona; intro: string }) {
  const guardian = useGuardian(persona.guardianId ?? '');
  const students = useStudents({});
  const lookups = useLookups();
  const children = (students.data ?? []).filter((student) => guardian.data?.studentIds.includes(student.id));
  const [childId, setChildId] = useState('');
  const child = children.find((candidate) => candidate.id === childId) ?? children[0];
  if (guardian.isLoading || students.isLoading || !lookups.ready) return <Loading />;
  return (
    <>
      <PageHeader title="Timetable" subtitle={intro} actions={children.length > 1 && <Select label="Child" value={child?.id ?? ''} onValueChange={setChildId} options={children.map((childOption) => ({ value: childOption.id, label: `${childOption.firstName} · ${lookups.className(childOption.classGroupId).split(' – ')[0]}` }))} />} />
      {child ? <ClassWeek classGroupId={child.classGroupId} title={`${child.firstName}’s week · ${lookups.className(child.classGroupId)}`} /> : <EmptyState title="No children linked" />}
    </>
  );
}

function StudentTimetable({ studentId, intro }: { studentId: string; intro: string }) {
  const student = useStudent(studentId);
  const lookups = useLookups();
  if (student.isLoading || !lookups.ready) return <Loading />;
  return (
    <>
      <PageHeader title="Timetable" subtitle={intro} />
      <ClassWeek classGroupId={student.data!.classGroupId} title={lookups.className(student.data!.classGroupId)} />
    </>
  );
}

function StaffTimetable({ persona, intro }: { persona: Persona; intro: string }) {
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const classes = useClassGroups(scope);
  const staff = useStaff();
  const teaching = useTeaching();
  const lookups = useLookups();
  const leader = can(persona, 'timetable.edit');
  // Teachers see their own classes; leadership and the proprietor see every class (the proprietor read-only).
  const seesAll = persona.role !== 'teacher';
  const mine = teacherClassIds(persona);
  const [generating, setGenerating] = useState(false);
  const [view, setView] = useState<'class' | 'teacher'>(leader ? 'class' : 'teacher');
  const [classId, setClassId] = useState('');
  const [staffId, setStaffId] = useState(persona.staffId ?? '');
  if (classes.isLoading || staff.isLoading || teaching.isLoading || !lookups.ready) return <Loading />;

  const classOptions = classes.data!.filter((classGroup) => seesAll || mine.includes(classGroup.id));
  const selectedClass = classOptions.find((classOption) => classOption.id === classId) ?? classOptions[0];
  const teachers = staff.data!.filter((staffMember) => staffMember.role === 'Teacher' && staffMember.employmentStatus === 'active' && (!scope || staffMember.campusId === scope) && teaching.data!.some((assignment) => assignment.staffId === staffMember.id && assignment.subject));
  const teacherId = seesAll ? (teachers.some((teacher) => teacher.id === staffId) ? staffId : teachers[0]?.id ?? '') : persona.staffId ?? '';

  return (
    <>
      <PageHeader title="Timetable" subtitle={intro} actions={<span className="flex flex-wrap items-center gap-3"><GuideLink topic="timetable" />{leader && <Button onClick={() => setGenerating(true)}><Wand2 className="size-4" aria-hidden /> Generate timetable</Button>}</span>} />
      {generating && <GenerateModal persona={persona} defaultCampus={scope} onClose={() => setGenerating(false)} />}
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div role="tablist" aria-label="Timetable view" className="flex gap-1 rounded-xl border border-line bg-white p-1">
          {([['class', 'By class'], ['teacher', seesAll ? 'By teacher' : 'My week']] as const).map(([tabKey, label]) => (
            <button key={tabKey} role="tab" aria-selected={view === tabKey} onClick={() => setView(tabKey)} className={clsx('min-h-10 rounded-lg px-4 text-sm font-medium', view === tabKey ? 'bg-brand-700 text-white' : 'hover:bg-canvas')}>{label}</button>
          ))}
        </div>
        {view === 'class' && selectedClass && <div className="w-64"><Select label="Class" value={selectedClass.id} onValueChange={setClassId} options={classOptions.map((classOption) => ({ value: classOption.id, label: classOption.displayName }))} /></div>}
        {view === 'teacher' && seesAll && teacherId && <div className="w-64"><Select label="Teacher" value={teacherId} onValueChange={setStaffId} options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.fullName }))} /></div>}
      </div>
      {view === 'class' ? (selectedClass ? <ClassWeek classGroupId={selectedClass.id} title={selectedClass.displayName} editable={leader} classGroup={selectedClass} /> : <EmptyState title="No classes" />) : teacherId ? <TeacherWeek staffId={teacherId} /> : <EmptyState title="No teachers" />}
    </>
  );
}

function ClassWeek({ classGroupId, title, editable = false, classGroup }: { classGroupId: string; title: string; editable?: boolean; classGroup?: ClassGroup }) {
  const slots = useTimetable({ classGroupId });
  const lookups = useLookups();
  const [editing, setEditing] = useState<{ day: number; period: number } | null>(null);
  if (slots.isLoading || !lookups.ready) return <Loading />;
  const at = (day: number, period: number) => slots.data!.find((slot) => slot.day === day && slot.period === period);
  return (
    <>
      <Week
        title={title}
        subtitle={`${slots.data!.length} lessons a week${editable ? ' · select a lesson to change it' : ''}`}
        cell={(day, period) => {
          const slot = at(day, period);
          return {
            main: slot?.subject ?? 'Free period',
            detail: slot?.staffId ? lookups.staffName(slot.staffId) : undefined,
            empty: !slot,
            onClick: editable ? () => setEditing({ day, period }) : undefined,
          };
        }}
      />
      {editing && classGroup && <EditSlot classGroup={classGroup} day={editing.day} period={editing.period} current={at(editing.day, editing.period)} onClose={() => setEditing(null)} />}
    </>
  );
}

function TeacherWeek({ staffId }: { staffId: string }) {
  const slots = useTimetable({ staffId });
  const lookups = useLookups();
  if (slots.isLoading || !lookups.ready) return <Loading />;
  const at = (day: number, period: number) => slots.data!.filter((slot) => slot.day === day && slot.period === period);
  const classes = new Set(slots.data!.map((slot) => slot.classGroupId)).size;
  return (
    <Week
      title={lookups.staffName(staffId)}
      subtitle={`${new Set(slots.data!.map((slot) => `${slot.day}|${slot.period}`)).size} lessons a week across ${classes} class${classes === 1 ? '' : 'es'}`}
      cell={(day, period) => {
        const here = at(day, period);
        // A combined class (one teacher, two classes taught together) shows both class names.
        return here.length
          ? { main: here[0]!.subject, detail: here.map((slot) => lookups.className(slot.classGroupId).split(' – ')[0]).join(' + ') }
          : { main: 'Free', empty: true };
      }}
    />
  );
}

type Cell = { main: string; detail?: string; empty?: boolean; onClick?: () => void };

function Week({ title, subtitle, cell }: { title: string; subtitle: string; cell: (day: number, period: number) => Cell }) {
  const [day, setDay] = useState<number>(todayDay <= 5 ? todayDay : 1);
  const render = (weekday: number, period: number) => {
    const content = cell(weekday, period);
    const body = (
      <>
        <span className={clsx('block font-medium', content.empty && 'font-normal text-muted')}>{content.main}</span>
        {content.detail && <span className="block text-xs text-muted">{content.detail}</span>}
      </>
    );
    return content.onClick ? <button onClick={content.onClick} className="w-full rounded-md px-1 py-0.5 text-left hover:bg-brand-50 focus-visible:bg-brand-50">{body}</button> : body;
  };
  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} />
      {/* Phones: one day at a time. */}
      <div className="md:hidden">
        <div role="tablist" aria-label="Day" className="flex gap-1 overflow-x-auto border-b border-line px-4 py-2">
          {SCHOOL_DAYS.map((weekday) => (
            <button key={weekday} role="tab" aria-selected={day === weekday} onClick={() => setDay(weekday)} className={clsx('min-h-10 shrink-0 rounded-lg px-3 text-sm', day === weekday ? 'bg-brand-700 text-white' : 'hover:bg-canvas')}>
              {DAY_NAMES[weekday - 1]!.slice(0, 3)}{weekday === todayDay && <span className="sr-only"> (today)</span>}
            </button>
          ))}
        </div>
        <ol className="divide-y divide-line">
          {SCHOOL_DAY.map((dayPart) => (
            <li key={dayPart.startsAt} className={clsx('flex gap-3 px-4 py-2.5 text-sm', dayPart.kind === 'break' && 'bg-canvas text-muted')}>
              <span className="w-24 shrink-0 tabular-nums text-muted">{dayPart.startsAt}–{dayPart.endsAt}</span>
              <span className="min-w-0 flex-1">{dayPart.kind === 'break' ? dayPart.label : render(day, dayPart.period)}</span>
            </li>
          ))}
        </ol>
      </div>
      {/* Larger screens: the whole week. */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="w-28 px-3 py-2 font-medium">Time</th>
              {SCHOOL_DAYS.map((weekday) => <th key={weekday} className={clsx('px-3 py-2 font-medium', weekday === todayDay && 'bg-brand-50 text-brand-800')}>{DAY_NAMES[weekday - 1]}{weekday === todayDay && ' (today)'}</th>)}
            </tr>
          </thead>
          <tbody>
            {SCHOOL_DAY.map((dayPart) =>
              dayPart.kind === 'break' ? (
                <tr key={dayPart.startsAt} className="border-b border-line bg-canvas text-xs text-muted">
                  <td className="px-3 py-1.5 tabular-nums">{dayPart.startsAt}–{dayPart.endsAt}</td>
                  <td colSpan={5} className="px-3 py-1.5 text-center">{dayPart.label}</td>
                </tr>
              ) : (
                <tr key={dayPart.startsAt} className="border-b border-line align-top last:border-0">
                  <td className="px-3 py-2 text-xs tabular-nums text-muted">{dayPart.startsAt}–{dayPart.endsAt}</td>
                  {SCHOOL_DAYS.map((weekday) => <td key={weekday} className={clsx('px-2 py-1.5', weekday === todayDay && 'bg-brand-50/50')}>{render(weekday, dayPart.period)}</td>)}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function EditSlot({ classGroup, day, period, current, onClose }: { classGroup: ClassGroup; day: number; period: number; current?: TimetableSlot; onClose: () => void }) {
  const teaching = useTeaching();
  const lookups = useLookups();
  const persona = usePersona();
  const save = useSetTimetableSlot();
  const [subject, setSubject] = useState(current?.subject ?? 'free');
  const teacher = subject === 'free' ? null : teacherFor(teaching.data ?? [], classGroup.id, subject);
  const time = SCHOOL_DAY.find((dayPart) => dayPart.kind === 'lesson' && dayPart.period === period)!;
  return (
    <Modal
      open
      title={`${classGroup.displayName}: ${DAY_NAMES[day - 1]} ${time.startsAt}`}
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={save.isPending} onClick={() => save.mutate({ classGroupId: classGroup.id, day, period, subject: subject === 'free' ? null : subject, actorId: persona.staffId ?? persona.id }, { onSuccess: onClose })}>Save</Button></>}
    >
      <Field label="Lesson">{(id) => <Select id={id} value={subject} onValueChange={setSubject} options={[{ value: 'free', label: 'Free period' }, ...classGroup.subjects.map((subjectOption) => ({ value: subjectOption, label: subjectOption }))]} />}</Field>
      <p className="text-sm text-muted">{subject === 'free' ? 'No lesson at this time.' : teacher ? `Taught by ${lookups.staffName(teacher)} (from Who teaches what).` : 'No teacher is assigned to this subject yet.'}</p>
      <ErrorNote error={save.error} />
    </Modal>
  );
}

const countBy = <Item,>(items: Item[], key: (item: Item) => string) => items.reduce((counts, item) => counts.set(key(item), (counts.get(key(item)) ?? 0) + 1), new Map<string, number>());

/**
 * Generate a campus timetable from the school's rules: lessons a week per subject, the most of one subject
 * a day, and teachers' days off. Preview first; applying replaces that campus's timetable.
 */
function GenerateModal({ persona, defaultCampus, onClose }: { persona: Persona; defaultCampus: string | null; onClose: () => void }) {
  const lookups = useLookups();
  const saved = useTimetableRules();
  const allClasses = useClassGroups();
  const staff = useStaff();
  const teaching = useTeaching();
  const generate = useGenerateTimetable();
  const campuses = lookups.school?.campuses.filter((campus) => !persona.campusId || campus.id === persona.campusId) ?? [];
  const [campusId, setCampusId] = useState(persona.campusId ?? defaultCampus ?? campuses[0]?.id ?? '');
  const [rules, setRules] = useState<TimetableRules | null>(null);
  const [section, setSection] = useState<SectionName | ''>('');
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof generate.mutateAsync>> | null>(null);
  useEffect(() => { if (saved.data && !rules) setRules(structuredClone(saved.data)); }, [saved.data, rules]);
  if (!rules || allClasses.isLoading || staff.isLoading || teaching.isLoading || !lookups.ready) return <Modal open title="Generate timetable" onClose={onClose}><Loading variant="inline" /></Modal>;

  const classes = allClasses.data!.filter((classGroup) => classGroup.campusId === campusId);
  const sections = [...new Set(classes.map((classGroup) => classGroup.section))];
  const selectedSection = (section && sections.includes(section) ? section : sections[0]) as SectionName | undefined;
  const sectionClasses = classes.filter((classGroup) => classGroup.section === selectedSection);
  const subjects = [...new Set(sectionClasses.flatMap((classGroup) => classGroup.subjects))];
  const defaults = sectionClasses[0] ? weeklyPeriods(sectionClasses[0].subjects) : {};
  const teachers = staff.data!.filter((staffMember) => staffMember.employmentStatus === 'active' && (staffMember.campusId === campusId || staffMember.alsoAt?.includes(campusId)) && teaching.data!.some((assignment) => assignment.staffId === staffMember.id && assignment.subject && classes.some((classGroup) => classGroup.id === assignment.classGroupId)));
  const change = (next: TimetableRules) => { setRules(next); setPreview(null); };
  const setWeekly = (subject: string, raw: string) => {
    const own = { ...(rules.weekly[selectedSection!] ?? {}) };
    if (raw === '') delete own[subject];
    else own[subject] = Math.max(0, Math.min(10, Math.round(Number(raw)) || 0));
    change({ ...rules, weekly: { ...rules.weekly, [selectedSection!]: own } });
  };
  const toggleAway = (staffId: string, day: number) => {
    const days = rules.unavailable[staffId] ?? [];
    const next = days.includes(day) ? days.filter((offDay) => offDay !== day) : [...days, day].sort();
    const unavailable = { ...rules.unavailable, [staffId]: next };
    if (next.length === 0) delete unavailable[staffId];
    change({ ...rules, unavailable });
  };
  const run = (apply: boolean) => generate.mutate({ campusId, rules, actorId: persona.staffId ?? persona.id, apply }, { onSuccess: (result) => (apply ? onClose() : setPreview(result)) });

  return (
    <Modal
      open
      size="xl"
      title="Generate timetable"
      onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="secondary" busy={generate.isPending && !generate.variables?.apply} onClick={() => run(false)}>Preview</Button>
        <Button disabled={!preview} busy={generate.isPending && generate.variables?.apply} onClick={() => run(true)}>Apply to {lookups.campusName(campusId)}</Button>
      </>}
    >
      <p className="text-sm text-muted">The generator never double-books a teacher or a class, spreads each subject across the week, and keeps to your rules. Applying replaces this campus’s current timetable, including lessons changed by hand. Other campuses are not touched.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {campuses.length > 1 && <Field label="Campus">{(id) => <Select id={id} value={campusId} onValueChange={(value) => { setCampusId(value); setPreview(null); }} options={campuses.map((campus) => ({ value: campus.id, label: campus.name }))} />}</Field>}
        <Field label="Most lessons of one subject a day">{(id) => <Select id={id} value={String(rules.maxPerDay)} onValueChange={(value) => change({ ...rules, maxPerDay: Number(value) })} options={[1, 2, 3, 4].map((limit) => ({ value: String(limit), label: String(limit) }))} />}</Field>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="text-sm font-semibold">Lessons a week</h3>
          {sections.length > 1 && <div className="w-56"><Select label="Section" size="sm" value={selectedSection ?? ''} onValueChange={(value) => setSection(value as SectionName)} options={sections.map((sectionOption) => ({ value: sectionOption, label: sectionOption }))} /></div>}
        </div>
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {subjects.map((subject) => (
            <label key={subject} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0">{subject}</span>
              <Input type="number" min={0} max={10} inputMode="numeric" aria-label={`${subject} lessons a week, ${selectedSection}`} placeholder={String(defaults[subject] ?? '')} value={rules.weekly[selectedSection!]?.[subject] ?? ''} onChange={(event) => setWeekly(subject, event.target.value)} className="w-20 text-right" />
            </label>
          ))}
        </div>
        <p className="text-xs text-muted">Leave a box empty to use the default share (shown greyed). Each class has {WEEKLY_PERIODS} lessons a week: {sectionClasses.map((classGroup) => `${classGroup.displayName.split(' – ')[0]} ${Object.values(lessonsFor(classGroup, rules)).reduce((total, lessonCount) => total + lessonCount, 0)}`).join(' · ')}.</p>
      </section>

      <details className="rounded-lg border border-line">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Teachers’ days off {Object.keys(rules.unavailable).length > 0 && <Badge tone="info">{Object.keys(rules.unavailable).length} set</Badge>}</summary>
        <ul className="max-h-64 divide-y divide-line overflow-y-auto border-t border-line">
          {teachers.map((teacher) => (
            <li key={teacher.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
              <span className="min-w-0 truncate">{teacher.fullName}</span>
              <span className="flex gap-1">
                {SCHOOL_DAYS.map((weekday) => {
                  const off = rules.unavailable[teacher.id]?.includes(weekday) ?? false;
                  return <button key={weekday} type="button" aria-pressed={off} aria-label={`${teacher.fullName} away on ${DAY_NAMES[weekday - 1]}`} onClick={() => toggleAway(teacher.id, weekday)} className={clsx('min-h-9 min-w-11 rounded-md border px-2 text-xs font-medium', off ? 'border-bad bg-red-50 text-bad' : 'border-line hover:bg-canvas')}>{DAY_NAMES[weekday - 1]!.slice(0, 3)}</button>;
                })}
              </span>
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-4 py-2 text-xs text-muted">Red days: the teacher is not in school, so none of their lessons are placed then.</p>
      </details>

      <ErrorNote error={generate.error} />
      {preview && (
        <div className={clsx('rounded-xl border p-4 text-sm', preview.unplaced.length ? 'border-amber-200 bg-amber-50' : 'border-green-200 bg-green-50')}>
          <p className="font-semibold">{preview.lessons} lessons placed for {preview.classes} classes, with no clashes.</p>
          {preview.unplaced.length === 0 ? <p className="mt-1">Everything fits. Apply to replace the current timetable.</p> : (
            <>
              <p className="mt-1">{preview.unplaced.length} lesson{preview.unplaced.length === 1 ? '' : 's'} could not be placed within your rules. Fewer lessons a week, a higher daily limit or fewer days off would help. If you apply, these stay unscheduled:</p>
              <ul className="mt-2 list-disc pl-5">
                {[...countBy(preview.unplaced, (lesson) => `${lookups.className(lesson.classGroupId).split(' – ')[0]} · ${lesson.subject}${lesson.staffId ? ` (${lookups.staffName(lesson.staffId)})` : ''}`)].map(([label, count]) => <li key={label}>{label}{count > 1 ? ` × ${count}` : ''}</li>)}
              </ul>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
