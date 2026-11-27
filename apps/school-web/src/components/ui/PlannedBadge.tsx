import { getCapability, type CapabilityKey } from '@nurtura/capabilities';
import { Badge } from './Badge';

/** Planned-capability badge driven by the shared registry (PRD §10.3). */
export function PlannedBadge({ capability }: { capability: CapabilityKey }) {
  return <Badge tone="neutral">Planned · {getCapability(capability).milestone}</Badge>;
}
