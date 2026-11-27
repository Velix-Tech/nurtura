import type { ReportCard, Student } from '../data/types';
import { formatDate } from '../domain/dates';
import { Badge } from './ui';

/** A published report card: a frozen snapshot of the term (blueprint doc 03: grading.report_card). */
export function ReportCardView({ card, student, schoolName }: { card: ReportCard; student: Student; schoolName: string }) {
  const rate = Math.round((card.attendance.present / card.attendance.schoolDays) * 100);
  return (
    <article className="space-y-5 text-sm">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">{schoolName}</p>
          <h3 className="mt-1 text-lg font-semibold">{student.firstName} {student.lastName}</h3>
          <p className="text-muted">{card.className} · {card.term}, {card.session} session · {student.nurturaId}</p>
        </div>
        <Badge tone="ok">{card.outcome}</Badge>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full text-left [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium [&_th]:text-muted [&_tbody_tr]:border-t [&_tbody_tr]:border-line">
          <thead>
            <tr><th>Subject</th><th className="text-right">1st CA (20)</th><th className="text-right">2nd CA (20)</th><th className="text-right">Exam (60)</th><th className="text-right">Total</th><th>Grade</th><th className="hidden sm:table-cell">Remark</th></tr>
          </thead>
          <tbody className="tabular-nums">
            {card.lines.map((line) => (
              <tr key={line.subject}>
                <td className="font-medium">{line.subject}</td>
                <td className="text-right">{line.ca1}</td>
                <td className="text-right">{line.ca2}</td>
                <td className="text-right">{line.exam}</td>
                <td className="text-right font-semibold">{line.total}</td>
                <td>{line.grade}</td>
                <td className="hidden text-muted sm:table-cell">{line.remark}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-canvas p-3"><dt className="text-xs text-muted">Average</dt><dd className="text-lg font-semibold tabular-nums">{card.average}%</dd></div>
        <div className="rounded-lg bg-canvas p-3"><dt className="text-xs text-muted">Attendance</dt><dd className="text-lg font-semibold tabular-nums">{card.attendance.present} of {card.attendance.schoolDays} days ({rate}%)</dd></div>
        <div className="rounded-lg bg-canvas p-3"><dt className="text-xs text-muted">Next term begins</dt><dd className="text-lg font-semibold">{formatDate(card.nextTermBegins, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>
      </dl>
      <div className="space-y-3">
        <div><p className="text-xs font-medium text-muted">Class teacher's comment</p><p>{card.classTeacherComment}</p></div>
        <div><p className="text-xs font-medium text-muted">Head teacher's comment</p><p>{card.principalComment}</p></div>
      </div>
      <p className="text-xs text-muted">Published {formatDate(card.publishedAt)}. Report cards are frozen when published; any correction is issued as a new revision.</p>
    </article>
  );
}
