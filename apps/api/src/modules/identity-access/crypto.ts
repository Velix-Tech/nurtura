import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

// Argon2id with library defaults (blueprint doc 05 §4.5). No custom cryptography.
export const hashPassword = (password: string): Promise<string> => hash(password);

export async function verifyPassword(stored: string | undefined, password: string): Promise<boolean> {
  // Verify against a fixed dummy hash when the user doesn't exist, so timing doesn't reveal accounts.
  const target = stored ?? (await dummyHash);
  const ok = await verify(target, password).catch(() => false);
  return stored !== undefined && ok;
}
const dummyHash = hash('nurtura-dummy-password-for-timing');

/** 256-bit random token for sessions and invitations; only its SHA-256 is stored. */
export function newToken(): { token: string; hash: Buffer } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export const hashToken = (token: string): Buffer => createHash('sha256').update(token).digest();

export function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}
