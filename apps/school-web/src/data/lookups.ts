import { useMemo } from 'react';
import { useClassGroups, useSchool, useStaff } from './queries';
import type { Campus, ClassGroup, Staff } from './types';

/** Name lookups shared by many screens (one fetch, memoised maps). */
export function useLookups() {
  const school = useSchool();
  const classes = useClassGroups();
  const staff = useStaff();
  return useMemo(() => {
    const classById = new Map<string, ClassGroup>((classes.data ?? []).map((classGroup) => [classGroup.id, classGroup]));
    const staffById = new Map<string, Staff>((staff.data ?? []).map((staffMember) => [staffMember.id, staffMember]));
    const campusById = new Map<string, Campus>((school.data?.campuses ?? []).map((campus) => [campus.id, campus]));
    return {
      ready: !!(school.data && classes.data && staff.data),
      school: school.data,
      className: (id: string) => classById.get(id)?.displayName ?? '—',
      classGroup: (id: string) => classById.get(id),
      staffName: (id: string) => staffById.get(id)?.fullName ?? 'Staff member',
      campusName: (id: string) => campusById.get(id)?.name ?? '—',
    };
  }, [school.data, classes.data, staff.data]);
}
