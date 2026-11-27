import type { SectionName, SeniorStream } from '../data/types';

/**
 * Default Nigerian class ladder: Creche → Nursery 1–3 → Primary 1–6 → JSS 1–3 → SSS 1–3. Students are
 * promoted after Third Term. Primary 6 → JSS 1 usually follows Common Entrance; SSS 3 graduates after
 * WAEC/NECO. Schools can change the ladder.
 */
export const LEVEL_LADDER = [
  'Creche', 'Nursery 1', 'Nursery 2', 'Nursery 3',
  'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6',
  'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3',
] as const;

export const SENIOR_STREAMS: SeniorStream[] = ['Science', 'Arts', 'Commercial'];

export function sectionOfLevel(level: string): SectionName {
  if (level.startsWith('SSS')) return 'Senior Secondary';
  if (level.startsWith('JSS')) return 'Junior Secondary';
  if (level.startsWith('Primary')) return 'Primary';
  if (level.startsWith('Nursery')) return 'Nursery';
  if (level === 'Creche') return 'Creche';
  throw new Error(`Unknown level ${level}: add it to the school's class ladder`);
}

export const isSecondary = (section: SectionName) => section === 'Junior Secondary' || section === 'Senior Secondary';

// Default subject lists, broadly following the NERDC basic-education and senior-secondary curricula as
// private schools commonly timetable them. Schools edit these per class in settings.
const CRECHE = ['Sensory Play', 'Early Language', 'Rhymes and Songs', 'Music and Movement', 'Self-care and Routines'];
const NURSERY = ['Literacy', 'Numeracy', 'Phonics', 'Rhymes and Social Habits', 'Creative Arts', 'Health Habits'];
const PRIMARY_CORE = [
  'English Language', 'Mathematics', 'Basic Science', 'Social Studies', 'Civic Education', 'Cultural and Creative Arts',
  'Physical and Health Education', 'Religious Studies', 'Yoruba', 'Verbal Reasoning', 'Quantitative Reasoning', 'Computer Studies',
];
const JSS = [
  'English Language', 'Mathematics', 'Basic Science', 'Basic Technology', 'Social Studies', 'Civic Education', 'Security Education',
  'Business Studies', 'Computer Studies', 'French', 'Yoruba', 'Agricultural Science', 'Home Economics', 'Cultural and Creative Arts',
  'Physical and Health Education', 'Religious Studies',
];
const SSS_CORE = ['English Language', 'Mathematics', 'Civic Education', 'Computer Studies'];
const SSS_STREAM: Record<SeniorStream, string[]> = {
  Science: ['Physics', 'Chemistry', 'Biology', 'Further Mathematics', 'Agricultural Science', 'Geography'],
  Arts: ['Literature in English', 'Government', 'History', 'Christian Religious Studies', 'Yoruba', 'Economics'],
  Commercial: ['Economics', 'Financial Accounting', 'Commerce', 'Office Practice', 'Marketing', 'Government'],
};

/** The subjects a new class at this level takes by default. Senior classes need a stream. */
export function subjectsFor(level: string, stream?: SeniorStream): string[] {
  const section = sectionOfLevel(level);
  const levelNumber = Number(level.match(/\d+$/)?.[0] ?? 0);
  switch (section) {
    case 'Creche': return CRECHE;
    case 'Nursery': return levelNumber >= 2 ? [...NURSERY, 'Basic Science', ...(levelNumber === 3 ? ['Handwriting'] : [])] : NURSERY;
    case 'Primary': return levelNumber <= 3 ? [...PRIMARY_CORE, 'Handwriting'] : [...PRIMARY_CORE, 'Agricultural Science', 'Home Economics'];
    case 'Junior Secondary': return JSS;
    case 'Senior Secondary': return [...SSS_CORE, ...SSS_STREAM[stream ?? 'Science']];
  }
}
