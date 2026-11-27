import { describe, expect, it } from 'vitest';
import { firstDirection, sortRows } from './sorting';

const classes = [
  { name: 'Nursery 10', attendance: 91 },
  { name: 'Nursery 2', attendance: null },
  { name: 'creche A', attendance: 95 },
  { name: 'Nursery 1A', attendance: 91 },
];

describe('sortRows', () => {
  it('sorts text naturally and ignores case', () => {
    expect(sortRows(classes, (row) => row.name, 'asc').map((row) => row.name)).toEqual(['creche A', 'Nursery 1A', 'Nursery 2', 'Nursery 10']);
  });

  it('keeps missing values last in both directions and ties in their original order', () => {
    expect(sortRows(classes, (row) => row.attendance, 'desc').map((row) => row.name)).toEqual(['creche A', 'Nursery 10', 'Nursery 1A', 'Nursery 2']);
    expect(sortRows(classes, (row) => row.attendance, 'asc').map((row) => row.name)).toEqual(['Nursery 10', 'Nursery 1A', 'creche A', 'Nursery 2']);
  });

  it('does not change the input', () => {
    const before = [...classes];
    sortRows(classes, (row) => row.name, 'desc');
    expect(classes).toEqual(before);
  });

  it('first click: numbers highest first, text A to Z', () => {
    expect(firstDirection(classes, (row) => row.attendance)).toBe('desc');
    expect(firstDirection(classes, (row) => row.name)).toBe('asc');
  });
});
