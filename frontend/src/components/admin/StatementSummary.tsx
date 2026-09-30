import { formatMonthYear, formatPointsLabel } from '../../lib/format'
import type { UserHistory } from '../../services/usersApi'

interface StatementSummaryProps {
  history: Pick<UserHistory, 'user' | 'totalPoints' | 'monthlyTotals'>
}

/** Cabeçalho do extrato: total acumulado e totais por mês (mais recente primeiro). */
export function StatementSummary({ history }: StatementSummaryProps) {
  const { totalPoints, monthlyTotals } = history
  return (
    <div className="space-y-4">
      <p className="text-ink">
        Total acumulado: <strong className="text-xl">{formatPointsLabel(totalPoints)}</strong>
      </p>
      <section aria-labelledby="monthly-totals-heading">
        <h3 id="monthly-totals-heading" className="mb-2 text-base font-semibold text-ink">
          Totais mensais
        </h3>
        {monthlyTotals.length === 0 ? (
          <p className="text-sm text-ink-muted">Nenhuma pontuação registrada ainda.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {monthlyTotals.map((total) => (
              <li
                key={`${total.year}-${total.month}`}
                className="rounded-md border border-line bg-surface-muted px-3 py-2 text-sm"
              >
                <span className="block text-ink-muted">{formatMonthYear(total)}</span>
                <span className={`block font-semibold ${total.points < 0 ? 'text-danger' : 'text-ink'}`}>
                  {formatPointsLabel(total.points)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
