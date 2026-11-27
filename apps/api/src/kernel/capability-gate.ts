import { type CapabilityKey, getCapability } from '@nurtura/capabilities';
import { AppError } from './errors';

export type GateReason = 'planned' | 'simulated';

/**
 * Capability gate (blueprint TD-14). M1 checks build status only; tenant flags, plan entitlements and
 * subscription restrictions are added in M3 and M10 behind this same function.
 */
export function can(_tenantId: string, key: CapabilityKey): { allowed: true } | { allowed: false; reason: GateReason } {
  const cap = getCapability(key);
  return cap.status === 'functional' ? { allowed: true } : { allowed: false, reason: cap.status };
}

export function requireCapability(tenantId: string, key: CapabilityKey): void {
  const result = can(tenantId, key);
  if (!result.allowed) {
    throw new AppError(403, 'capability.not_available', 'This feature is not available yet', `${key} is ${result.reason}`);
  }
}
