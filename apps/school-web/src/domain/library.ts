import type { Loan } from '../data/types';
import { addDays } from './dates';

export const LOAN_DAYS = 14;
export const MAX_STUDENT_LOANS = 2;

export const isActive = (loan: Loan) => !loan.returnedOn;
export const isOverdue = (loan: Loan, today: string) => isActive(loan) && loan.dueOn < today;
export const dueFrom = (issuedOn: string) => addDays(issuedOn, LOAN_DAYS);
/** Copies on the shelf. */
export const available = (copies: number, loans: Loan[]) => copies - loans.filter(isActive).length;
