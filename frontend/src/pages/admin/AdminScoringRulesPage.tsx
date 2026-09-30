import { ScoringRulesEditor } from '../../components/admin/ScoringRulesEditor'
import { EmptyState } from '../../components/feedback/EmptyState'
import { ErrorState } from '../../components/feedback/ErrorState'
import { ListSkeleton } from '../../components/feedback/ListSkeleton'
import { useScoringRules } from '../../hooks/useScoringRules'
import { useToast } from '../../hooks/useToast'
import { useUpdateScoringRule } from '../../hooks/useUpdateScoringRule'
import { getErrorMessage } from '../../lib/errorMessages'
import { formatPoints } from '../../lib/format'
import { RULE_LABELS } from '../../lib/labels'
import type { ConfigurableEventType, UpdateScoringRuleInput } from '../../services/adminApi'

/** Pesos do motor de pontuação, com justificativa por alteração. */
export function AdminScoringRulesPage() {
  const toast = useToast()
  const rulesQuery = useScoringRules()
  const updateMutation = useUpdateScoringRule()

  const handleSave = async (eventType: ConfigurableEventType, input: UpdateScoringRuleInput) => {
    try {
      const result = await updateMutation.mutateAsync({ eventType, ...input })
      const name = RULE_LABELS[eventType].name
      if (result.changed) {
        toast.success(
          `Peso de “${name}” alterado de ${formatPoints(result.previousPoints)} para ${formatPoints(result.rule.points)} pontos.`,
        )
      } else {
        toast.info(`Nenhuma alteração: ${formatPoints(result.rule.points)} já é o peso de “${name}”. Nada foi gravado.`)
      }
    } catch (error) {
      toast.error(getErrorMessage(error))
      throw error
    }
  }

  const savingEventType = updateMutation.isPending ? (updateMutation.variables?.eventType ?? null) : null

  return (
    <section aria-labelledby="rules-heading" className="space-y-4">
      <h2 id="rules-heading" className="text-xl font-semibold text-ink">
        Regras de pontuação
      </h2>
      {rulesQuery.isPending && <ListSkeleton label="Carregando regras" rows={3} rowClassName="h-40" />}
      {rulesQuery.isError && (
        <ErrorState
          title="Não foi possível carregar as regras"
          message={getErrorMessage(rulesQuery.error)}
          onRetry={() => void rulesQuery.refetch()}
          isRetrying={rulesQuery.isFetching}
        />
      )}
      {rulesQuery.isSuccess && rulesQuery.data.length === 0 && (
        <EmptyState
          title="Nenhuma regra configurada"
          description="As regras de pontuação são criadas pelo seed do banco."
        />
      )}
      {rulesQuery.isSuccess && rulesQuery.data.length > 0 && (
        <ScoringRulesEditor rules={rulesQuery.data} onSave={handleSave} savingEventType={savingEventType} />
      )}
    </section>
  )
}
