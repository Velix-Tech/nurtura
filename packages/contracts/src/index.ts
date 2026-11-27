// Request/response contracts shared by the API and the web apps (single source of truth, blueprint TD-10).
import { z } from 'zod';

export const POLICY_VERSIONS = {
  terms: '2026-11-25',
  privacy: '2026-11-25',
  age_declaration_18_plus: '2026-11-25',
} as const;

const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(10, 'Use at least 10 characters').max(256);

// Platform ------------------------------------------------------------------

export const CreateSchoolRequest = z.object({
  schoolName: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,62}$/, 'Lowercase letters, numbers and hyphens'),
  shortCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,6}$/, '2–6 letters or numbers'),
  campusName: z.string().trim().min(2).max(120),
  proprietor: z.object({ fullName: z.string().trim().min(2).max(120), email }),
});
export type CreateSchoolRequest = z.infer<typeof CreateSchoolRequest>;

export const CreateSchoolResponse = z.object({
  schoolId: z.string().uuid(),
  campusId: z.string().uuid(),
  invitationUrl: z.string().url(),
});
export type CreateSchoolResponse = z.infer<typeof CreateSchoolResponse>;

// Invitations and auth ---------------------------------------------------------

export const InvitationView = z.object({
  schoolName: z.string(),
  email: z.string(),
  fullName: z.string().nullable(),
  purpose: z.enum(['staff', 'guardian']),
  status: z.enum(['pending', 'accepted', 'expired', 'revoked']),
});
export type InvitationView = z.infer<typeof InvitationView>;

export const AcceptInvitationRequest = z.object({
  fullName: z.string().trim().min(2).max(120),
  password,
  confirm18Plus: z.literal(true, { errorMap: () => ({ message: 'You must confirm you are 18 or older' }) }),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'You must accept the Terms and Privacy Policy' }) }),
});
export type AcceptInvitationRequest = z.infer<typeof AcceptInvitationRequest>;

export const SignInRequest = z.object({ email, password: z.string().min(1).max(256) });
export type SignInRequest = z.infer<typeof SignInRequest>;

// Me and schools -----------------------------------------------------------------

export const MeResponse = z.object({
  user: z.object({ id: z.string().uuid(), fullName: z.string() }),
  schools: z.array(z.object({ id: z.string().uuid(), name: z.string(), slug: z.string() })),
});
export type MeResponse = z.infer<typeof MeResponse>;

export const SchoolResponse = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  shortCode: z.string(),
  status: z.string(),
  timezone: z.string(),
  currency: z.string(),
  campuses: z.array(z.object({ id: z.string().uuid(), code: z.string(), name: z.string(), status: z.string() })),
});
export type SchoolResponse = z.infer<typeof SchoolResponse>;

// Errors (RFC 9457 problem details) ---------------------------------------------------

export const Problem = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number(),
  code: z.string(),
  detail: z.string().optional(),
  errors: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  requestId: z.string().optional(),
});
export type Problem = z.infer<typeof Problem>;
