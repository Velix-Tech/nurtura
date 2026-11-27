// Early-warning indicators (blueprint 12 M18). Transparent rules, applied the same way to every child, that
// prompt a conversation. They are not predictions, scores of a child's worth, or labels, and they never
// trigger anything automatically.

export const THRESHOLDS = { attendanceBelow: 85, caAverageBelow: 45, dropPoints: 15, unpaidShareAbove: 0.5 };

export type IndicatorKey = 'attendance' | 'ca_low' | 'ca_drop' | 'fees';
export interface Indicator { key: IndicatorKey; label: string; detail: string; finance?: boolean }

export function indicatorsFor(studentData: { attendance: number | null; average: number | null; previousAverage: number | null; invoicedKobo: number; outstandingKobo: number }, options: { includeFinance: boolean }): Indicator[] {
  const out: Indicator[] = [];
  if (studentData.attendance !== null && studentData.attendance < THRESHOLDS.attendanceBelow) out.push({ key: 'attendance', label: 'Attendance', detail: `${studentData.attendance}% over the last 11 school days (below ${THRESHOLDS.attendanceBelow}%)` });
  if (studentData.average !== null && studentData.average < THRESHOLDS.caAverageBelow) out.push({ key: 'ca_low', label: 'Assessment', detail: `CA average ${studentData.average}% (below ${THRESHOLDS.caAverageBelow}%)` });
  if (studentData.average !== null && studentData.previousAverage !== null && studentData.previousAverage - studentData.average >= THRESHOLDS.dropPoints) out.push({ key: 'ca_drop', label: 'Change', detail: `Down ${Math.round((studentData.previousAverage - studentData.average) * 10) / 10} points on last term (${studentData.previousAverage}% → ${studentData.average}%)` });
  if (options.includeFinance && studentData.invoicedKobo > 0 && studentData.outstandingKobo / studentData.invoicedKobo > THRESHOLDS.unpaidShareAbove) out.push({ key: 'fees', label: 'Fees', detail: `${Math.round((studentData.outstandingKobo / studentData.invoicedKobo) * 100)}% of this term’s fees unpaid`, finance: true });
  return out;
}

/**
 * Two or more non-financial indicators suggest a check-in conversation; one is "keep an eye". Unpaid fees
 * alone never flag a child: money is a conversation with the family, not a sign about the child.
 */
export const levelOf = (indicators: Indicator[]): 'check_in' | 'watch' | null => {
  const nonFinancialCount = indicators.filter((indicator) => !indicator.finance).length;
  return nonFinancialCount >= 2 ? 'check_in' : nonFinancialCount === 1 ? 'watch' : null;
};
