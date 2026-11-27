import type { AdmissionApplication, ApplicationStatus, Campus, Guardian, SeniorStream } from '../data/types';
import { LEVEL_LADDER, SENIOR_STREAMS, sectionOfLevel } from './curriculum';

// Admission pipeline (PRD §3.1, blueprint 03 `admission_application`): an application moves forward one
// step at a time; acceptance leads to enrolment, which creates the student record.

export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  applied: 'New application', assessment: 'Assessment', offered: 'Place offered', accepted: 'Offer accepted', enrolled: 'Enrolled', declined: 'Not offered', withdrawn: 'Withdrawn',
};

const NEXT: Record<ApplicationStatus, ApplicationStatus[]> = {
  applied: ['assessment', 'offered', 'declined', 'withdrawn'],
  assessment: ['offered', 'declined', 'withdrawn'],
  offered: ['accepted', 'withdrawn'],
  accepted: ['enrolled', 'withdrawn'],
  enrolled: [],
  declined: [],
  withdrawn: [],
};

export const canMove = (from: ApplicationStatus, to: ApplicationStatus) => NEXT[from].includes(to);
export const isOpen = (applicationStatus: ApplicationStatus) => NEXT[applicationStatus].length > 0;

/** Usual age on 1 September for each level (Creche 2 … SSS 3 17); a guide for the admissions officer, not a rule. */
export const typicalAge = (level: string): number | null => {
  const ladderIndex = LEVEL_LADDER.indexOf(level as (typeof LEVEL_LADDER)[number]);
  return ladderIndex < 0 ? null : ladderIndex + 2;
};

/** Nigerian mobile numbers in local (0803…) or international (+234803…) form, normalised to +234. */
export function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, '');
  const match = digits.match(/^(?:\+?234|0)([789][01]\d{8})$/);
  return match ? `+234${match[1]}` : null;
}

// Optional, sensitive fields (NDPA 2023): never required, and "not stated" is always allowed.
export const RELIGIONS = ['Christianity', 'Islam', 'Traditional', 'Other'] as const;

// Bulk upload ------------------------------------------------------------------------------------------

export type NewApplication = Omit<AdmissionApplication, 'id' | 'reference' | 'status' | 'history' | 'createdAt' | 'assessment' | 'decisionNote' | 'enrolledStudentId'>;

/** Columns of the upload template, in order. Required columns are marked in the template header row. */
export const APPLICANT_COLUMNS = [
  'first_name', 'middle_name', 'last_name', 'date_of_birth', 'sex', 'level', 'stream', 'campus',
  'guardian_name', 'guardian_relationship', 'guardian_phone', 'guardian_email', 'previous_school', 'religion', 'denomination', 'notes',
] as const;
const REQUIRED = ['first_name', 'last_name', 'date_of_birth', 'sex', 'level', 'guardian_name', 'guardian_phone'] as const;

export const applicantTemplate = (): string =>
  `${APPLICANT_COLUMNS.join(',')}\nAda,Chiamaka,Obi,2021-03-14,F,Nursery 1,,,Ngozi Obi,Mother,0803 123 4567,ngozi@example.com,,Christianity,Catholic,\n`;

/** RFC 4180 CSV: commas, quoted fields with "" escapes, CRLF or LF line ends. Blank lines are skipped. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, ''); // Excel adds a byte-order mark
  for (let index = 0; index < source.length; index++) {
    const character = source[index]!;
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') { field += '"'; index++; }
      else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"') quoted = true;
    else if (character === ',') { row.push(field); field = ''; }
    else if (character === '\n' || character === '\r') {
      if (character === '\r' && source[index + 1] === '\n') index++;
      row.push(field); field = '';
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
    } else field += character;
  }
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

/** "2021-03-14" or "14/03/2021" (the usual Nigerian order) to ISO, or null. */
export function parseDob(raw: string): string | null {
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  const dayMonthYearMatch = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(trimmed);
  const [year, month, day] = isoMatch ? [isoMatch[1], isoMatch[2], isoMatch[3]] : dayMonthYearMatch ? [dayMonthYearMatch[3], dayMonthYearMatch[2], dayMonthYearMatch[1]] : [];
  if (!year || !month || !day) return null;
  const out = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${out}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(out) ? out : null;
}

const squash = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

export interface ApplicantRow {
  /** Spreadsheet line number (the header is line 1). */
  line: number;
  name: string;
  input: NewApplication | null;
  errors: string[];
}

/**
 * Reads an uploaded applicant list. Each row is checked here so the preview can show what is wrong; the
 * server checks every row again (phone, duplicates, existing students) when importing.
 */
export function applicantRowsFromCsv(text: string, campuses: Campus[], defaultCampusId: string | null): { rows: ApplicantRow[]; problem: string | null } {
  const [header, ...body] = parseCsv(text);
  if (!header) return { rows: [], problem: 'The file is empty.' };
  const columns = header.map((heading) => heading.trim().toLowerCase().replace(/[\s*]+/g, '_').replace(/_+$/, ''));
  const missing = REQUIRED.filter((column) => !columns.includes(column));
  if (missing.length) return { rows: [], problem: `Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Download the template to see the expected columns.` };
  if (body.length === 0) return { rows: [], problem: 'The file has a header row but no applicants.' };
  if (body.length > 500) return { rows: [], problem: 'Upload at most 500 applicants at a time.' };

  const rows = body.map((cells, index): ApplicantRow => {
    const get = (column: (typeof APPLICANT_COLUMNS)[number]) => (cells[columns.indexOf(column)] ?? '').trim();
    const errors: string[] = [];
    const firstName = get('first_name');
    const lastName = get('last_name');
    if (firstName.length < 2 || lastName.length < 2) errors.push('First name and surname are required');
    const dateOfBirth = parseDob(get('date_of_birth'));
    if (!dateOfBirth) errors.push('Date of birth must be like 2021-03-14 or 14/03/2021');
    const sexRaw = squash(get('sex'));
    const sex = ['f', 'female', 'girl'].includes(sexRaw) ? 'F' : ['m', 'male', 'boy'].includes(sexRaw) ? 'M' : null;
    if (!sex) errors.push('Sex must be F or M');
    const level = LEVEL_LADDER.find((ladderLevel) => squash(ladderLevel) === squash(get('level')));
    if (!level) errors.push(`Unknown class level “${get('level')}”`);
    let stream: SeniorStream | undefined;
    if (level && sectionOfLevel(level) === 'Senior Secondary') {
      stream = SENIOR_STREAMS.find((seniorStream) => squash(seniorStream) === squash(get('stream')));
      if (!stream) errors.push('Senior secondary applicants need a stream: Science, Arts or Commercial');
    }
    const campusRaw = squash(get('campus'));
    const campus = campusRaw ? campuses.find((candidate) => squash(candidate.code) === campusRaw || squash(candidate.name) === campusRaw || squash(candidate.name.replace(/campus/i, '')) === campusRaw) : campuses.find((candidate) => candidate.id === defaultCampusId);
    if (!campus) errors.push(campusRaw ? `Unknown campus “${get('campus')}”` : 'Say which campus (or choose a campus before uploading)');
    const relationshipRaw = squash(get('guardian_relationship'));
    const relationship: Guardian['relationship'] = relationshipRaw === 'mother' ? 'Mother' : relationshipRaw === 'father' ? 'Father' : 'Guardian';
    const guardianName = get('guardian_name');
    if (guardianName.length < 3) errors.push('Parent or guardian name is required');
    const phone = get('guardian_phone');
    if (!normalisePhone(phone)) errors.push('Parent phone must be a Nigerian mobile number');
    const email = get('guardian_email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Email address does not look right');
    const religionRaw = get('religion');
    const religion = religionRaw ? RELIGIONS.find((religionOption) => squash(religionOption) === squash(religionRaw)) : undefined;
    if (religionRaw && !religion) errors.push(`Religion must be one of ${RELIGIONS.join(', ')}, or left blank`);
    const name = [firstName, lastName].filter(Boolean).join(' ') || `Line ${index + 2}`;
    if (errors.length) return { line: index + 2, name, input: null, errors };
    return {
      line: index + 2,
      name,
      errors,
      input: {
        campusId: campus!.id, levelSought: level!, stream,
        child: { firstName, middleName: get('middle_name') || undefined, lastName, dateOfBirth: dateOfBirth!, sex: sex!, religion, denomination: get('denomination') || undefined },
        guardian: { fullName: guardianName, relationship, phone, email: email || null },
        previousSchool: get('previous_school') || null, notes: get('notes') || null,
      },
    };
  });
  return { rows, problem: null };
}
