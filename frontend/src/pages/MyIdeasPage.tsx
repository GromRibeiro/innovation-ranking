import { useState } from 'react'
import { EmptyState } from '../components/feedback/EmptyState'
import { ErrorState } from '../components/feedback/ErrorState'
import { ListSkeleton } from '../components/feedback/ListSkeleton'
import { IdeaForm } from '../components/ideas/IdeaForm'
import { IdeaList } from '../components/ideas/IdeaList'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { useChangeIdeaStatus } from '../hooks/useChangeIdeaStatus'
import { useCreateIdea } from '../hooks/useCreateIdea'
import { useMyIdeas } from '../hooks/useMyIdeas'
import { useToast } from '../hooks/useToast'
import { getErrorMessage } from '../lib/errorMessages'
import { formatSignedPoints } from '../lib/format'
import type { CreateIdeaInput, IdeaMutationResponse, IdeaStatus, MyIdea } from '../services/ideasApi'

/** Complemento do toast de envio: a categoria vem da classificação assíncrona por IA. */
export const CATEGORY_PENDING_NOTE = 'A categoria será definida automaticamente em instantes.'

function statusSuccessMessage({ idea, scoreEvent }: IdeaMutationResponse): string {
  const points = scoreEvent ? ` (${formatSignedPoints(scoreEvent.points)} pontos)` : ''
  switch (idea.status) {
    case 'APPROVED_FOR_EVALUATION':
      return `Ideia aprovada para avaliação${points}.`
    case 'IMPLEMENTED':
      return `Ideia implementada${points}.`
    case 'REJECTED':
      return 'Ideia rejeitada. Nenhum ponto foi lançado.'
    default:
      return 'Status da ideia atualizado.'
  }
}

/**
 * "Minhas ideias": envio de ideia e lista com simulação da avaliação
 * (aprovação, implementação e rejeição, conforme `allowedTransitions` do servidor).
 */
export function MyIdeasPage() {
  const toast = useToast()
  const ideasQuery = useMyIdeas()
  const createMutation = useCreateIdea()
  const statusMutation = useChangeIdeaStatus()
  const [rejecting, setRejecting] = useState<MyIdea | null>(null)

  const handleCreate = async (input: CreateIdeaInput) => {
    try {
      const response = await createMutation.mutateAsync(input)
      const points = response.scoreEvent ? ` Você ganhou ${formatSignedPoints(response.scoreEvent.points)} pontos.` : ''
      toast.success(`Ideia enviada!${points} ${CATEGORY_PENDING_NOTE}`)
    } catch (error) {
      toast.error(getErrorMessage(error))
      throw error
    }
  }

  const changeStatus = (idea: MyIdea, status: IdeaStatus) => {
    statusMutation.mutate(
      { ideaId: idea.id, status },
      {
        onSuccess: (response) => toast.success(statusSuccessMessage(response)),
        onError: (error) => toast.error(getErrorMessage(error)),
        onSettled: () => setRejecting(null),
      },
    )
  }

  const handleChangeStatus = (idea: MyIdea, status: IdeaStatus) => {
    if (status === 'REJECTED') setRejecting(idea)
    else changeStatus(idea, status)
  }

  const pending = statusMutation.isPending && statusMutation.variables ? statusMutation.variables : null

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">Minhas ideias</h1>
        <p className="mt-1 text-ink-muted">
          Envie ideias e acompanhe a pontuação: 10 pontos no envio, 50 na aprovação para avaliação e 200 na
          implementação (pesos padrão).
        </p>
      </div>

      <section aria-labelledby="new-idea-heading" className="rounded-lg border border-line bg-surface p-4 sm:p-6">
        <h2 id="new-idea-heading" className="mb-4 text-lg font-semibold text-ink">
          Enviar nova ideia
        </h2>
        <IdeaForm onSubmit={handleCreate} isSubmitting={createMutation.isPending} />
      </section>

      <section aria-labelledby="ideas-heading" className="space-y-3">
        <h2 id="ideas-heading" className="text-lg font-semibold text-ink">
          Ideias enviadas
        </h2>
        {ideasQuery.isPending && <ListSkeleton label="Carregando ideias" rows={3} rowClassName="h-32" />}
        {ideasQuery.isError && (
          <ErrorState
            title="Não foi possível carregar suas ideias"
            message={getErrorMessage(ideasQuery.error)}
            onRetry={() => void ideasQuery.refetch()}
            isRetrying={ideasQuery.isFetching}
          />
        )}
        {ideasQuery.isSuccess && ideasQuery.data.length === 0 && (
          <EmptyState
            title="Você ainda não enviou ideias"
            description="Use o formulário acima para enviar a primeira e ganhar seus primeiros pontos."
          />
        )}
        {ideasQuery.isSuccess && ideasQuery.data.length > 0 && (
          <IdeaList ideas={ideasQuery.data} onChangeStatus={handleChangeStatus} pending={pending} />
        )}
      </section>

      {rejecting && (
        <ConfirmDialog
          title="Rejeitar ideia?"
          confirmLabel="Rejeitar ideia"
          onConfirm={() => changeStatus(rejecting, 'REJECTED')}
          onCancel={() => setRejecting(null)}
          isSubmitting={statusMutation.isPending}
        >
          <p>
            A ideia <strong className="break-words">{rejecting.title}</strong> será marcada como rejeitada. A
            rejeição não gera pontos e não pode ser desfeita.
          </p>
        </ConfirmDialog>
      )}
    </div>
  )
}
