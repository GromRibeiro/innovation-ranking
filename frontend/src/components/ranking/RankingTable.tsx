import { EmptyState } from '../feedback/EmptyState'
import { formatPoints, formatPointsLabel, formatRank } from '../../lib/format'
import type { RankingItem } from '../../services/api'

interface RankingTableProps {
  /** Classificação completa (inclui o Top 3, que também aparece no pódio). */
  items: RankingItem[]
  caption?: string
}

export const EMPTY_RANKING_TITLE = 'Nenhuma pontuação neste período'

/** Ids dos usuários com a mesma pontuação de um vizinho (empate já desfeito pelo backend). */
function findTiedUserIds(items: RankingItem[]): Set<number> {
  const tied = new Set<number>()
  items.forEach((item, index) => {
    const next = items[index + 1]
    if (next && next.points === item.points) {
      tied.add(item.userId)
      tied.add(next.userId)
    }
  })
  return tied
}

function TieBadge() {
  return (
    <span className="ml-2 inline-block rounded-full border border-line px-2 py-0.5 text-xs font-medium text-ink-muted">
      Empate
    </span>
  )
}

/**
 * Tabela semântica a partir de `md`; abaixo disso, lista de cartões
 * (sem overflow horizontal da página). Não reordena por pontos: usa o
 * `rank` do backend, que já aplica os critérios de desempate.
 */
export function RankingTable({ items, caption = 'Classificação do período' }: RankingTableProps) {
  if (items.length === 0) return <EmptyState title={EMPTY_RANKING_TITLE} />

  const rows = [...items].sort((a, b) => a.rank - b.rank)
  const tied = findTiedUserIds(rows)

  return (
    <section aria-labelledby="ranking-table-heading">
      <h2 id="ranking-table-heading" className="mb-3 text-lg font-semibold text-ink">
        Classificação
      </h2>

      <ol aria-label={caption} className="space-y-2 md:hidden">
        {rows.map((item) => (
          <li
            key={item.userId}
            className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-surface p-3"
          >
            <span className="w-10 shrink-0 text-center text-lg font-bold text-primary">
              {formatRank(item.rank)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words text-ink">{item.name}</p>
              <p className="text-sm break-words text-ink-muted">{item.department}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-semibold text-ink">{formatPointsLabel(item.points)}</p>
              {tied.has(item.userId) && <TieBadge />}
            </div>
          </li>
        ))}
      </ol>

      <div className="hidden overflow-x-auto rounded-lg border border-line md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-surface-muted text-ink-muted">
            <tr>
              <th scope="col" className="w-24 px-4 py-3 font-semibold">
                Posição
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Colaborador
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Departamento
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                Pontos
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.userId} className="border-t border-line">
                <td className="px-4 py-3 font-bold text-primary">{formatRank(item.rank)}</td>
                <th scope="row" className="px-4 py-3 font-semibold text-ink">
                  {item.name}
                </th>
                <td className="px-4 py-3 text-ink-muted">{item.department}</td>
                <td className="px-4 py-3 text-right font-semibold text-ink">
                  {formatPoints(item.points)}
                  {tied.has(item.userId) && <TieBadge />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {tied.size > 0 && (
        <p className="mt-3 text-xs text-ink-muted">
          Empate em pontos: fica à frente quem atingiu a pontuação primeiro no período.
        </p>
      )}
    </section>
  )
}
