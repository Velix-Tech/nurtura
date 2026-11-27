// ID and pickup cards. The QR holds only an identifier, never personal details, and is meant to be scanned by
// staff (a teacher taking the roll, the gate at pickup), never used by a child to check themselves in: a
// printed code never changes, so anyone holding a photo of it could otherwise "attend".

const PREFIX = 'NURTURA';

export const studentCardPayload = (nurturaId: string): string => `${PREFIX}:S:${nurturaId}`;
export const pickupCardPayload = (guardianId: string): string => `${PREFIX}:G:${guardianId}`;

/** A Nurtura student ID typed by hand, e.g. "BPS-7KQ2M9X" (school code, then seven characters). */
const BARE_STUDENT_ID = /^[A-Z]{2,5}-[2-9A-HJ-NP-Z]{7}$/;

export type CardScan = { kind: 'student'; nurturaId: string } | { kind: 'pickup'; guardianId: string };

/** What a scanner (or a person typing) produced, or null if it is not a Nurtura card. */
export function parseCardScan(raw: string): CardScan | null {
  const text = raw.trim();
  const match = /^NURTURA:([SG]):(.+)$/i.exec(text);
  if (match) {
    const id = match[2]!.trim();
    if (!id) return null;
    return match[1]!.toUpperCase() === 'S' ? { kind: 'student', nurturaId: id.toUpperCase() } : { kind: 'pickup', guardianId: id };
  }
  const bare = text.toUpperCase();
  return BARE_STUDENT_ID.test(bare) ? { kind: 'student', nurturaId: bare } : null;
}

/** Current local time as "HH:MM", for comparing a scan with the school's late time. */
export const clockNow = (date = new Date()): string => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
