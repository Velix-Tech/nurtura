import { Megaphone, Siren } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Select, Textarea, type Tone } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAnnouncements, useAudienceReach, useClassGroups, usePublishAnnouncement, useSchool } from '../data/queries';
import type { AnnouncementCategory, Audience, Persona } from '../data/types';
import { can, teacherClassIds } from '../domain/access';
import { formatDate, formatTime } from '../domain/dates';
import { usePersona, useSession } from '../session';

const CATEGORY: Record<AnnouncementCategory, { label: string; tone: Tone }> = {
  general: { label: 'General', tone: 'neutral' },
  resumption: { label: 'Resumption', tone: 'brand' },
  pta: { label: 'PTA', tone: 'info' },
  exams: { label: 'Examinations', tone: 'warn' },
  event: { label: 'Event', tone: 'ok' },
  fees: { label: 'Fees', tone: 'neutral' },
  emergency: { label: 'Emergency', tone: 'bad' },
};

const encode = (audience: Audience) => (audience.type === 'school' ? 'school' : audience.type === 'campus' ? `campus:${audience.campusId}` : audience.type === 'class' ? `class:${audience.classGroupId}` : `staff:${audience.campusId ?? 'all'}`);
function decode(value: string): Audience {
  const [type, id] = value.split(':') as [string, string | undefined];
  if (type === 'campus') return { type: 'campus', campusId: id! };
  if (type === 'class') return { type: 'class', classGroupId: id! };
  if (type === 'staff') return { type: 'staff', campusId: id === 'all' ? null : id! };
  return { type: 'school' };
}

export function AnnouncementsPage() {
  const persona = usePersona();
  const { campusId } = useSession();
  const lookups = useLookups();
  const [composing, setComposing] = useState(false);
  const isParent = persona.role === 'parent' || persona.role === 'adult_student';
  const list = useAnnouncements(
    persona.role === 'adult_student' ? { studentId: persona.studentId } : isParent ? { guardianId: persona.guardianId } : { staffView: { campusId, classGroupIds: persona.role === 'teacher' ? teacherClassIds(persona) : undefined } },
  );

  const audienceLabel = (audience: Audience) =>
    audience.type === 'school' ? 'Whole school' : audience.type === 'campus' ? lookups.campusName(audience.campusId) : audience.type === 'class' ? lookups.className(audience.classGroupId) : audience.campusId ? `Staff, ${lookups.campusName(audience.campusId)}` : 'All staff';

  return (
    <>
      <PageHeader
        title="Announcements"
        subtitle={isParent ? 'From your children’s school' : 'Notices to families and staff'}
        actions={can(persona, 'announcement.publish') && <Button onClick={() => setComposing(true)}><Megaphone className="size-4" aria-hidden /> New announcement</Button>}
      />
      {list.isLoading || !lookups.ready ? <Loading variant="inline" /> : list.error ? <ErrorNote error={list.error} /> : list.data!.length === 0 ? (
        <Card><EmptyState title="No announcements yet" /></Card>
      ) : (
        <div className="space-y-4">
          {list.data!.map((announcement) => (
            <Card key={announcement.id} className={announcement.category === 'emergency' ? 'border-red-200 p-5' : 'p-5'}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={CATEGORY[announcement.category].tone}>{announcement.category === 'emergency' && <Siren className="size-3" aria-hidden />}{CATEGORY[announcement.category].label}</Badge>
                {!isParent && <Badge>{audienceLabel(announcement.audience)}</Badge>}
                <span className="text-xs text-muted">{formatDate(announcement.publishedAt)} · {formatTime(announcement.publishedAt)} · {lookups.staffName(announcement.authorId)}</span>
              </div>
              <h2 className="mt-2 text-lg font-semibold">{announcement.title}</h2>
              <p className="mt-1 text-sm whitespace-pre-line">{announcement.body}</p>
              {!isParent && <p className="mt-3 text-xs text-muted">Reached {announcement.reached} {announcement.audience.type === 'staff' ? 'staff' : 'families'} (simulated delivery reports)</p>}
            </Card>
          ))}
        </div>
      )}
      {composing && <Composer persona={persona} onClose={() => setComposing(false)} />}
    </>
  );
}

function audienceOptions(persona: Persona, campuses: { id: string; name: string }[], classes: { id: string; displayName: string; campusId: string }[]) {
  if (persona.role === 'teacher') {
    const mine = teacherClassIds(persona);
    return classes.filter((classGroup) => mine.includes(classGroup.id)).map((classGroup) => ({ value: `class:${classGroup.id}`, label: `Parents of ${classGroup.displayName}` }));
  }
  const inScope = (campusId: string) => !persona.campusId || persona.campusId === campusId;
  return [
    ...(persona.campusId ? [] : [{ value: 'school', label: 'Whole school (all families)' }]),
    ...campuses.filter((campus) => inScope(campus.id)).map((campus) => ({ value: `campus:${campus.id}`, label: `Families, ${campus.name}` })),
    ...classes.filter((classGroup) => inScope(classGroup.campusId)).map((classGroup) => ({ value: `class:${classGroup.id}`, label: `Parents of ${classGroup.displayName}` })),
    { value: `staff:${persona.campusId ?? 'all'}`, label: persona.campusId ? 'Staff on this campus' : 'All staff' },
  ];
}

function Composer({ persona, onClose }: { persona: Persona; onClose: () => void }) {
  const school = useSchool();
  const classes = useClassGroups();
  const publish = usePublishAnnouncement();
  const options = audienceOptions(persona, school.data?.campuses ?? [], classes.data ?? []);
  const [audience, setAudience] = useState(options[0]?.value ?? 'school');
  const [category, setCategory] = useState<AnnouncementCategory>('general');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const reach = useAudienceReach(decode(audience));
  const categories = (Object.keys(CATEGORY) as AnnouncementCategory[]).filter((announcementCategory) => announcementCategory !== 'emergency' || can(persona, 'announcement.emergency'));

  return (
    <Modal
      open
      size="lg"
      title="New announcement"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant={category === 'emergency' ? 'danger' : 'primary'}
            disabled={title.trim().length < 5 || body.trim().length < 10}
            busy={publish.isPending}
            onClick={() => publish.mutate({ input: { title, body, category, audience: decode(audience) }, authorId: persona.staffId ?? persona.id }, { onSuccess: onClose })}
          >
            Publish
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Who should receive it">{(id) => <Select id={id} value={audience} onValueChange={setAudience} options={options} />}</Field>
        <Field label="Category">{(id) => <Select id={id} value={category} onValueChange={(value) => setCategory(value as AnnouncementCategory)} options={categories.map((categoryOption) => ({ value: categoryOption, label: CATEGORY[categoryOption].label }))} />}</Field>
      </div>
      <Field label="Title">{(id) => <Input id={id} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Inter-house sports: Friday, 4 December" />}</Field>
      <Field label="Details">{(id) => <Textarea id={id} rows={5} value={body} onChange={(event) => setBody(event.target.value)} />}</Field>
      {reach.data && (
        <div className="rounded-lg bg-canvas px-4 py-3 text-sm">
          {decode(audience).type === 'staff' ? (
            <p>Reaches <strong>{reach.data.staff}</strong> staff members.</p>
          ) : (
            <>
              <p>Reaches <strong>{reach.data.guardians.length}</strong> families: {reach.data.viaApp} in the app, {reach.data.viaSms} by SMS.</p>
              {reach.data.excludedNoActiveChild > 0 && (
                <p className="mt-1 text-xs text-muted">{reach.data.excludedNoActiveChild} family not included: none of their children is enrolled any more.</p>
              )}
            </>
          )}
          {category === 'emergency' && <p className="mt-1 text-xs text-bad">Emergency notices go on every channel, including outside quiet hours.</p>}
        </div>
      )}
      <ErrorNote error={publish.error} />
    </Modal>
  );
}
