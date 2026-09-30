import { useId } from 'react'
import { formatDateTime, formatPointsLabel } from '../../lib/format'
import { TRANSITION_ACTION_LABELS } from '../../lib/labels'
import type { IdeaStatus, MyIdea } from '../../services/ideasApi'
import { buttonPrimary, buttonSecondary } from '../ui/styles'
import { IdeaClassification } from './IdeaClassification'
import { IdeaStatusBadge } from './IdeaStatusBadge'

/** Exibida quando há botões de simulação (IDEA_SELF_REVIEW ligado). */
export const SIMULATION_HINT =
  'Os botões de simulação representam a decisão do comitê de inovação; em produção, só avaliadores poderiam usá-los.'

/** Exibida quando há ideias em andamento, mas o servidor não libera nenhuma transição. */
export const REVIEW_BY_TEAM_NOTE =
  'A avaliação das ideias é feita pela equipe de avaliação. A simulação de aprovação está desligada neste ambiente.'

const FINAL_STATUSES: ReadonlySet<IdeaStatus> = new Set<IdeaStatus>(['IMPLEMENTED', 'REJECTED'])

export interface PendingTransition {
  ideaId: number
  status: IdeaStatus
}

interface IdeaListProps {
  ideas: MyIdea[]
  onChangeStatus: (idea: MyIdea, status: IdeaStatus) => void
  /** Transição em andamento: desabilita os botões da ideia e mostra "Salvando…". */
  pending?: PendingTransition | null
}

function IdeaCard({
  idea,
  onChangeStatus,
  pending,
}: {
  idea: MyIdea
  onChangeStatus: IdeaListProps['onChangeStatus']
  pending: PendingTransition | null
}) {
  const titleId = useId()
  const transitions = idea.allowedTransitions
  const isPending = pending?.ideaId === idea.id
  const showSummary = idea.aiStatus === 'COMPLETED' && Boolean(idea.summary)

  const dates = [
    { label: 'Enviada em', value: idea.submittedAt },
    { label: 'Aprovada em', value: idea.approvedAt },
    { label: 'Implementada em', value: idea.implementedAt },
    { label: 'Rejeitada em', value: idea.rejectedAt },
  ].filter((entry): entry is { label: string; value: string } => entry.value !== null)

  return (
    <li>
      <article aria-labelledby={titleId} className="rounded-lg border border-line bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 id={titleId} className="min-w-0 flex-1 font-semibold break-words text-ink">
            {idea.title}
          </h3>
          <IdeaStatusBadge status={idea.status} />
        </div>
        {showSummary && <p className="mt-1 text-sm break-words text-ink">{idea.summary}</p>}
        <div className="mt-2">
          <IdeaClassification aiStatus={idea.aiStatus} category={idea.category} />
        </div>
        <p className="mt-2 text-sm break-words whitespace-pre-line text-ink-muted">{idea.description}</p>
        <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
          {dates.map((entry) => (
            <div key={entry.label} className="flex gap-1">
              <dt className="text-ink-muted">{entry.label}</dt>
              <dd className="text-ink">{formatDateTime(entry.value)}</dd>
            </div>
          ))}
          <div className="flex gap-1">
            <dt className="text-ink-muted">Pontos</dt>
            <dd className="font-semibold text-ink">{formatPointsLabel(idea.points)}</dd>
          </div>
        </dl>
        {transitions.length > 0 && (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {transitions.map((status) => {
              const isThisPending = isPending && pending?.status === status
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => onChangeStatus(idea, status)}
                  disabled={isPending}
                  aria-describedby={titleId}
                  className={status === 'REJECTED' ? buttonSecondary : buttonPrimary}
                >
                  {isThisPending ? 'Salvando…' : TRANSITION_ACTION_LABELS[status]}
                </button>
              )
            })}
          </div>
        )}
      </article>
    </li>
  )
}

function listNote(ideas: MyIdea[]): string | null {
  if (ideas.some((idea) => idea.allowedTransitions.length > 0)) return SIMULATION_HINT
  if (ideas.some((idea) => !FINAL_STATUSES.has(idea.status))) return REVIEW_BY_TEAM_NOTE
  return null
}

/**
 * Lista das ideias do usuário, da mais recente à mais antiga. Os botões de
 * simulação vêm de `allowedTransitions` de cada ideia (regra do servidor).
 */
export function IdeaList({ ideas, onChangeStatus, pending = null }: IdeaListProps) {
  const note = listNote(ideas)
  return (
    <div className="space-y-3">
      {note && <p className="text-sm text-ink-muted">{note}</p>}
      <ul aria-label="Minhas ideias" className="space-y-3">
        {ideas.map((idea) => (
          <IdeaCard key={idea.id} idea={idea} onChangeStatus={onChangeStatus} pending={pending} />
        ))}
      </ul>
    </div>
  )
}
