import type { IdeaAiFields } from '../../services/ideasApi'
import { IdeaCategoryBadge } from './IdeaCategoryBadge'

type IdeaClassificationProps = Pick<IdeaAiFields, 'aiStatus' | 'category'>

/**
 * Situação da classificação por IA. A região `aria-live` fica sempre montada
 * para que a troca de "Classificando…" pela categoria seja anunciada.
 */
export function IdeaClassification({ aiStatus, category }: IdeaClassificationProps) {
  return (
    <span role="status" aria-live="polite" aria-atomic="true" className="inline-flex">
      {aiStatus === 'PENDING' ? (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-line px-2 py-0.5 text-xs text-ink-muted">
          <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
          Classificando…
        </span>
      ) : (
        <IdeaCategoryBadge category={aiStatus === 'COMPLETED' ? category : null} />
      )}
    </span>
  )
}
