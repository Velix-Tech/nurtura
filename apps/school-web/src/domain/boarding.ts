import type { BoardingRoll, Exeat } from '../data/types';

// Boarding (blueprint 12 M14). A boarder absent at roll call without an exeat is a missing-student alert:
// the house parent, the principal and the parents are told at once. An exeat past its return date without
// a check-in is overdue and is treated the same way.

/** Statuses a new roll starts with: boarders on an approved exeat that covers the date are pre-marked. */
export function defaultRoll(studentIds: string[], exeats: Exeat[], date: string): BoardingRoll['entries'] {
  return studentIds.map((studentId) => ({
    studentId,
    status: exeats.some((exeat) => exeat.studentId === studentId && (exeat.status === 'out' || exeat.status === 'approved') && exeat.leaveOn <= date && date < exeat.returnOn) ? 'on_exeat' : 'present',
  }));
}

export const isOverdue = (exeat: Exeat, today: string) => exeat.status === 'out' && exeat.returnOn < today;

/** Absent without leave: the students who trigger a missing-student alert. */
export const missingFrom = (entries: BoardingRoll['entries']) => entries.filter((entry) => entry.status === 'absent').map((entry) => entry.studentId);
