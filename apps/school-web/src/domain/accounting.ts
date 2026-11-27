import type { LedgerEntry, PaymentEvidence } from '../data/types';

// Accounting export and bank-statement matching (blueprint 12 M24).

export interface JournalLine { date: string; reference: string; account: string; debitKobo: number; creditKobo: number; studentId: string; description: string }

const INCOME: Record<string, string> = { Tuition: '4000 Tuition income', Books: '4100 Books and materials income', Development: '4200 Development levy income' };
const incomeAccount = (description: string) => INCOME[Object.keys(INCOME).find((key) => description.startsWith(key)) ?? ''] ?? '4900 Other fee income';

/** Double entry for each ledger line: every invoice, payment, discount and reversal balances. */
export function journalFor(ledger: LedgerEntry[]): JournalLine[] {
  return ledger.flatMap((ledgerEntry) => {
    const amountKobo = Math.abs(ledgerEntry.amountKobo);
    const base = { date: ledgerEntry.date, reference: ledgerEntry.receiptNo ?? ledgerEntry.id, studentId: ledgerEntry.studentId, description: ledgerEntry.description };
    switch (ledgerEntry.kind) {
      case 'invoice': return [{ ...base, account: '1100 Fees receivable', debitKobo: amountKobo, creditKobo: 0 }, { ...base, account: incomeAccount(ledgerEntry.description), debitKobo: 0, creditKobo: amountKobo }];
      case 'payment': return [{ ...base, account: '1000 Bank', debitKobo: amountKobo, creditKobo: 0 }, { ...base, account: '1100 Fees receivable', debitKobo: 0, creditKobo: amountKobo }];
      case 'discount': return [{ ...base, account: '4800 Discounts and scholarships', debitKobo: amountKobo, creditKobo: 0 }, { ...base, account: '1100 Fees receivable', debitKobo: 0, creditKobo: amountKobo }];
      case 'reversal': return ledgerEntry.amountKobo > 0
        ? [{ ...base, account: '1100 Fees receivable', debitKobo: amountKobo, creditKobo: 0 }, { ...base, account: '1000 Bank', debitKobo: 0, creditKobo: amountKobo }]
        : [{ ...base, account: '1000 Bank', debitKobo: amountKobo, creditKobo: 0 }, { ...base, account: '1100 Fees receivable', debitKobo: 0, creditKobo: amountKobo }];
    }
  });
}

/** CSV with quoting, and formula-injection protection for spreadsheet tools. */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (value: string | number) => {
    let text = String(value);
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

export interface StatementLine { date: string; amountKobo: number; narration: string }

/** Parses "date,amount,narration" lines. Debits (negative amounts) are skipped: only money in is matched. */
export function parseStatement(text: string): { lines: StatementLine[]; errors: string[] } {
  const lines: StatementLine[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const row = raw.trim();
    if (!row || /^date\b/i.test(row)) return;
    const match = row.match(/^(\d{4}-\d{2}-\d{2}),\s*"?(-?[\d,]+(?:\.\d{1,2})?)"?,\s*(.+)$/);
    if (!match) { errors.push(`Line ${index + 1}: expected date,amount,narration`); return; }
    const naira = Number(match[2]!.replace(/,/g, ''));
    if (naira > 0) lines.push({ date: match[1]!, amountKobo: Math.round(naira * 100), narration: match[3]!.replace(/^"|"$/g, '').trim() });
  });
  return { lines, errors };
}

export type Match = { line: StatementLine; evidenceId: string | null; confidence: 'reference' | 'amount_and_name' | 'none' };

/** Matches statement credits to parents' payment evidence: exact amount plus the reference, or the payer's name. */
export function matchStatement(lines: StatementLine[], evidence: PaymentEvidence[]): Match[] {
  const open = evidence.filter((paymentEvidence) => paymentEvidence.status === 'submitted' || paymentEvidence.status === 'clarification_requested');
  const used = new Set<string>();
  const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  return lines.map((line) => {
    const pick = (matches: (paymentEvidence: PaymentEvidence) => boolean) => open.find((paymentEvidence) => !used.has(paymentEvidence.id) && paymentEvidence.amountKobo === line.amountKobo && matches(paymentEvidence));
    const byRef = pick((paymentEvidence) => normalise(line.narration).includes(normalise(paymentEvidence.bankReference)));
    const byName = byRef ?? pick((paymentEvidence) => paymentEvidence.payerName.split(' ').every((namePart) => normalise(line.narration).includes(normalise(namePart))));
    const hit = byRef ?? byName;
    if (hit) used.add(hit.id);
    return { line, evidenceId: hit?.id ?? null, confidence: byRef ? 'reference' : byName ? 'amount_and_name' : 'none' };
  });
}

/** Regional benchmarks are shown only for groups large enough that no single school can be identified. */
export const MIN_CELL_SIZE = 5;
