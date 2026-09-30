import { formatPointsLabel } from '../../lib/format'
import type { RankingItem } from '../../services/api'
import { Medal, type MedalRank } from './Medal'

interface PodiumProps {
  /** Itens do ranking já classificados pelo backend; só os 3 primeiros são usados. */
  items: RankingItem[]
}

/**
 * DOM e mobile na ordem 1, 2, 3 (empilhado);
 * a partir de `md`, ordem visual 2–1–3 com o 1º lugar elevado.
 */
const PLACE_STYLES: Record<MedalRank, { order: string; card: string; pedestal: string }> = {
  1: { order: 'md:order-2', card: 'border-primary bg-primary-soft md:pb-8', pedestal: 'md:h-24' },
  2: { order: 'md:order-1', card: 'border-line bg-surface', pedestal: 'md:h-14' },
  3: { order: 'md:order-3', card: 'border-line bg-surface', pedestal: 'md:h-8' },
}

export function Podium({ items }: PodiumProps) {
  const top = [...items].sort((a, b) => a.rank - b.rank).slice(0, 3)
  if (top.length === 0) return null

  return (
    <section aria-labelledby="podium-heading">
      <h2 id="podium-heading" className="mb-3 text-lg font-semibold text-ink">
        Top 3
      </h2>
      <ol className="flex flex-col gap-3 md:flex-row md:items-end md:justify-center md:gap-4">
        {top.map((item, index) => {
          const place = (index + 1) as MedalRank
          const style = PLACE_STYLES[place]
          return (
            <li key={item.userId} className={`flex flex-col md:w-1/3 md:max-w-60 ${style.order}`}>
              <article
                aria-label={`${place}º lugar: ${item.name}`}
                className={`flex min-w-0 items-center gap-3 rounded-lg border p-4 md:flex-col md:text-center ${style.card}`}
              >
                <Medal rank={place} size={place === 1 ? 'lg' : 'md'} />
                <div className="min-w-0 flex-1 md:flex-none">
                  <p className="font-semibold break-words text-ink">{item.name}</p>
                  <p className="text-sm break-words text-ink-muted">{item.department}</p>
                </div>
                <p className="shrink-0 font-bold text-primary-dark">{formatPointsLabel(item.points)}</p>
              </article>
              <div
                aria-hidden="true"
                className={`hidden rounded-b-md bg-surface-muted md:block ${style.pedestal}`}
              />
            </li>
          )
        })}
      </ol>
    </section>
  )
}
