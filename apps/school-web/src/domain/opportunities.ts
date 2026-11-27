import type { Opportunity } from '../data/types';
import { ageOn } from './dates';

// Opportunity Network (PRD §4.12). Schools see verified, in-area opportunities; staff nominate eligible
// students; parents consent; organisers receive only what the school submits, never contact details.

export const SCHOOL_LOCATION = { state: 'Lagos', lga: 'Ikeja' };

/** Whether the opportunity reaches a school at this location. */
export function reaches(opportunity: Opportunity, at: { state: string; lgas: string[] }): boolean {
  if (opportunity.geography.scope === 'national') return true;
  if (opportunity.geography.state !== at.state) return false;
  return opportunity.geography.scope === 'state' || at.lgas.includes(opportunity.geography.lga ?? '');
}

/** Eligibility of one student, with the reason when not eligible. Age is taken on the event date. */
export function eligibility(opportunity: Opportunity, student: { dateOfBirth: string; level: string }): { ok: boolean; reason: string } {
  const age = ageOn(student.dateOfBirth, opportunity.eventDate);
  if (!opportunity.levels.includes(student.level)) return { ok: false, reason: `For ${opportunity.levels.join(', ')}` };
  if (age < opportunity.ageMin || age > opportunity.ageMax) return { ok: false, reason: `Age ${age} on the event date; needs ${opportunity.ageMin}–${opportunity.ageMax}` };
  return { ok: true, reason: `Age ${age} on the event date` };
}

/** The only details an organiser receives for a nominee. */
export const sharedWithOrganiser = (student: { firstName: string; lastName: string; dateOfBirth: string }, className: string, schoolName: string, eventDate: string) =>
  [`${student.firstName} ${student.lastName}`, `Age ${ageOn(student.dateOfBirth, eventDate)}`, className, schoolName];
