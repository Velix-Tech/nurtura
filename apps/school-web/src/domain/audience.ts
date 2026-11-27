import type { Audience, Guardian, Student } from '../data/types';

/** Does this audience include a student's family? (Only actively enrolled students count.) */
export function audienceIncludes(audience: Audience, student: Student): boolean {
  if (student.status !== 'active') return false;
  switch (audience.type) {
    case 'school':
      return true;
    case 'campus':
      return student.campusId === audience.campusId;
    case 'class':
      return student.classGroupId === audience.classGroupId;
    case 'staff':
      return false;
  }
}

export interface Reach {
  guardians: Guardian[];
  viaApp: number;
  viaSms: number;
  /** Guardians in scope only through children who have left: general messages no longer go to them. */
  excludedNoActiveChild: number;
}

/**
 * Guardian communication lifecycle (PRD §4.7, blueprint doc 07 §3.2): general school messages reach a guardian
 * only while at least one linked child is actively enrolled in the audience.
 */
export function reachOf(audience: Audience, students: Student[], guardians: Guardian[]): Reach {
  const byId = new Map(students.map((student) => [student.id, student]));
  const reached: Guardian[] = [];
  let excluded = 0;
  for (const guardian of guardians) {
    const kids = guardian.studentIds.map((id) => byId.get(id)).filter((student): student is Student => !!student);
    if (kids.some((student) => audienceIncludes(audience, student))) reached.push(guardian);
    else if (audience.type !== 'staff' && kids.length > 0 && kids.every((student) => student.status !== 'active') && kids.some((student) => audienceIncludes(audience, { ...student, status: 'active' }))) excluded += 1;
  }
  const viaApp = reached.filter((guardian) => guardian.hasApp).length;
  return { guardians: reached, viaApp, viaSms: reached.length - viaApp, excludedNoActiveChild: excluded };
}
