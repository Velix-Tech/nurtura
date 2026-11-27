import { getCapability } from '@nurtura/capabilities';
import { useParams } from '@tanstack/react-router';
import { Card, PageHeader, PlannedBadge } from '../components/ui';
import { NAV } from '../domain/access';

// Planned preview (PRD §10.3): designed but not built yet; read-only, no buttons that pretend to work.
const DESCRIPTIONS: Record<string, string[]> = {
  results: ['Score entry grids with configurable continuous assessment and exam weightings.', 'Approval and publication workflow with an audit trail.', 'Report cards with constructive comments, delivered to parents.'],
  messages: ['Conversations between parents and their child’s teachers or the school office.', 'Every conversation is about a named child and involves adults only.', 'Escalation to leadership and safeguarding reporting.'],
  exams: ['Supervised CBT sittings in school, started by an invigilator.', 'Server-controlled timing; the review window opens only after the whole sitting closes.', 'Scores and topic analytics for the school and parents; no access to questions afterwards.'],
  opportunities: ['Verified competitions, scholarships and programmes.', 'School nominations with parental consent.', 'Organisers never contact students directly.'],
  settings: ['Campuses, sections, levels, class arms and custom class names.', 'Academic sessions and terms.', 'Staff roles and permissions.'],
};

export function PlannedPage() {
  const { key = '' } = useParams({ strict: false });
  const item = NAV.find((navItem) => navItem.key === key && navItem.planned);
  if (!item?.planned) return <PageHeader title="Not found" />;
  const capability = getCapability(item.planned);

  return (
    <>
      <PageHeader title={item.label} subtitle={capability.label} actions={<PlannedBadge capability={item.planned} />} />
      <Card className="max-w-2xl p-6">
        <p className="font-medium">This part of Nurtura is designed and scheduled for milestone {capability.milestone}. It is not available yet.</p>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted">
          {(DESCRIPTIONS[key] ?? []).map((description) => <li key={description}>{description}</li>)}
        </ul>
      </Card>
    </>
  );
}
