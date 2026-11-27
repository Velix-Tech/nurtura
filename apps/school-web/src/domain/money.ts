import type { AcademicSession, LedgerEntry } from '../data/types';
import { termLabel } from './calendar';

const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });

/** Money is held in integer kobo everywhere; only formatting converts to naira. */
export const formatNaira = (kobo: number): string => naira.format(kobo / 100);

export const balanceOf = (entries: LedgerEntry[]): number => entries.reduce((sum, entry) => sum + entry.amountKobo, 0);

export interface StatementLine extends LedgerEntry {
  runningKobo: number;
}

/** Statement lines in date order with a running balance, so every balance can be explained line by line. */
export function statement(entries: LedgerEntry[]): StatementLine[] {
  let running = 0;
  return [...entries]
    .sort((first, second) => first.date.localeCompare(second.date) || first.id.localeCompare(second.id))
    .map((entry) => {
      running += entry.amountKobo;
      return { ...entry, runningKobo: running };
    });
}

/** The term a line belongs to: as recorded, or (for older lines) the term its date falls in. */
export const termOf = (ledgerEntry: LedgerEntry, session: AcademicSession): string => ledgerEntry.term ?? termLabel(session, ledgerEntry.date);

export interface TermStatement {
  term: string;
  lines: StatementLine[];
  billedKobo: number;
  /** Payments, discounts and reversals, as a positive amount. */
  creditedKobo: number;
  balanceKobo: number;
}

/** A statement per term, newest term first, each with its own running balance and totals. */
export function byTerm(entries: LedgerEntry[], session: AcademicSession): TermStatement[] {
  const groups = new Map<string, LedgerEntry[]>();
  for (const entry of entries) groups.set(termOf(entry, session), [...(groups.get(termOf(entry, session)) ?? []), entry]);
  return [...groups.entries()]
    .map(([term, list]) => ({
      term,
      lines: statement(list),
      billedKobo: list.filter((ledgerEntry) => ledgerEntry.amountKobo > 0).reduce((total, ledgerEntry) => total + ledgerEntry.amountKobo, 0),
      creditedKobo: -list.filter((ledgerEntry) => ledgerEntry.amountKobo < 0).reduce((total, ledgerEntry) => total + ledgerEntry.amountKobo, 0),
      balanceKobo: balanceOf(list),
    }))
    .sort((first, second) => (second.lines[0]?.date ?? '').localeCompare(first.lines[0]?.date ?? ''));
}

/** Which term a new payment goes toward: the oldest term still owing, else the current term. */
export function termToPay(entries: LedgerEntry[], session: AcademicSession, currentTerm: string): string {
  const owing = byTerm(entries, session).filter((termStatement) => termStatement.balanceKobo > 0);
  return owing.at(-1)?.term ?? currentTerm;
}

export type FeeState = 'paid' | 'part_paid' | 'unpaid' | 'in_credit';

export function feeState(entries: LedgerEntry[]): FeeState {
  const billed = entries.filter((entry) => entry.amountKobo > 0).reduce((total, entry) => total + entry.amountKobo, 0);
  const balance = balanceOf(entries);
  if (balance < 0) return 'in_credit';
  if (balance === 0) return 'paid';
  return balance < billed ? 'part_paid' : 'unpaid';
}
