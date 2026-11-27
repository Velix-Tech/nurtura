import type { AcademicSession, LedgerEntry } from '../data/types';
import { formatDate } from '../domain/dates';
import { byTerm, formatNaira } from '../domain/money';
import { Badge, EmptyState, InfoTip } from './ui';

/**
 * Every invoice and payment for one student, grouped by the term it was billed for or paid toward, so a
 * family (or the school) can check that no term was missed.
 */
export function InvoiceHistory({ entries, session }: { entries: LedgerEntry[]; session: AcademicSession }) {
  const terms = byTerm(entries, session);
  if (terms.length === 0) return <EmptyState title="No invoices yet" />;
  return (
    <div className="divide-y divide-line">
      {terms.map((term) => (
        <section key={term.term} className="break-inside-avoid">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-canvas px-5 py-2.5">
            <h3 className="text-sm font-semibold">{term.term}</h3>
            <span className="flex flex-wrap items-center gap-3 text-xs text-muted">
              <span>Billed {formatNaira(term.billedKobo)}</span>
              <span>Paid {formatNaira(term.creditedKobo)}</span>
              {term.balanceKobo > 0 ? <Badge tone="bad">{formatNaira(term.balanceKobo)} owing</Badge> : term.balanceKobo < 0 ? <Badge tone="info">{formatNaira(-term.balanceKobo)} in credit</Badge> : <Badge tone="ok">Settled</Badge>}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm [&_td]:px-5 [&_td]:py-2.5 [&_th]:px-5 [&_th]:py-2 [&_th]:font-medium [&_th]:text-muted">
              <thead><tr><th>Date</th><th>Item</th><th className="text-right">Amount</th><th className="hidden text-right sm:table-cell">Term balance <InfoTip label="About term balance">What was still owed for this term after this line. Each term is tracked on its own, so a payment always counts towards a named term.</InfoTip></th></tr></thead>
              <tbody className="[&_tr]:border-t [&_tr]:border-line">
                {term.lines.map((line) => (
                  <tr key={line.id}>
                    <td className="whitespace-nowrap text-muted">{formatDate(line.date)}</td>
                    <td>
                      {line.description}
                      {line.kind === 'payment' && <span className="block text-xs text-muted">Paid toward {term.term}{line.receiptNo && <> · receipt <span className="font-mono">{line.receiptNo}</span></>}</span>}
                    </td>
                    <td className={`text-right tabular-nums ${line.amountKobo < 0 ? 'text-ok' : ''}`}>{line.amountKobo < 0 ? '−' : ''}{formatNaira(Math.abs(line.amountKobo))}</td>
                    <td className="hidden text-right tabular-nums sm:table-cell">{formatNaira(line.runningKobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
