// Capability registry (blueprint TD-14, PRD §10.3): one list drives demo labels, the capability gate
// and phased rollout. Change a status here when a milestone ships.

export type CapabilityStatus = 'functional' | 'simulated' | 'planned';

export interface Capability {
  key: string;
  label: string;
  status: CapabilityStatus;
  milestone: string;
  /** Protected capabilities can never be restricted by subscription status (PRD §4.16). */
  protected?: boolean;
}

export const CAPABILITIES = [
  { key: 'school.setup', label: 'School and campus set-up', status: 'functional', milestone: 'M1' },
  { key: 'auth.email_password', label: 'Email and password sign-in', status: 'functional', milestone: 'M1' },
  { key: 'auth.phone_google_mfa', label: 'Phone, Google sign-in and MFA', status: 'planned', milestone: 'M2' },
  { key: 'academic.structure', label: 'Sections, levels and classes', status: 'planned', milestone: 'M3' },
  { key: 'people.students', label: 'Students, guardians and imports', status: 'planned', milestone: 'M4' },
  { key: 'attendance.record', label: 'Attendance registers', status: 'planned', milestone: 'M5', protected: true },
  { key: 'teaching.assignments', label: 'Assignments and parent notifications', status: 'planned', milestone: 'M6' },
  { key: 'announcements.emergency', label: 'Emergency announcements', status: 'planned', milestone: 'M6', protected: true },
  { key: 'comms.conversations', label: 'Parent–teacher messages', status: 'planned', milestone: 'M6' },
  { key: 'grading.report_cards', label: 'Results and report cards', status: 'planned', milestone: 'M7' },
  { key: 'finance.fees', label: 'Fees and payment confirmation', status: 'planned', milestone: 'M8' },
  { key: 'accounts.adult_student', label: 'Adult-student accounts', status: 'planned', milestone: 'M9' },
  { key: 'records.view', label: 'Viewing school records', status: 'functional', milestone: 'M1', protected: true },
  { key: 'data.export', label: 'Full school data export', status: 'planned', milestone: 'M10', protected: true },
  { key: 'exams.cbt', label: 'Supervised CBT and ExamPrep', status: 'planned', milestone: 'M15' },
  { key: 'opportunities.network', label: 'Opportunity Network', status: 'planned', milestone: 'M17' },
  { key: 'ai.assistant', label: 'School assistant', status: 'planned', milestone: 'M19' },
] as const satisfies readonly Capability[];

export type CapabilityKey = (typeof CAPABILITIES)[number]['key'];

export function getCapability(key: CapabilityKey): Capability {
  const found = CAPABILITIES.find((c) => c.key === key);
  if (!found) throw new Error(`Unknown capability ${key}`);
  return found;
}
