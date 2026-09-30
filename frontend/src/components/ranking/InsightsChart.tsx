import { Tab, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react'
import BarChartRounded from '@mui/icons-material/BarChartRounded'
import { useId } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { formatPoints } from '../../lib/format'
import {
  buildCategoryRows,
  buildComparisonRows,
  buildDepartmentRows,
  buildEventTypeRows,
  isEmptyInsightsPeriod,
  type ChartRow,
} from '../../lib/insights'
import type { InsightsStats, RankingInsightsResponse } from '../../services/insightsApi'
import { ErrorState } from '../feedback/ErrorState'
import { Icon } from '../ui/Icon'
import { InsightsChartSkeleton } from './RankingSkeletons'

export const INSIGHTS_CHART_TITLE = 'Gráficos do período'

/** Rótulos do eixo acima disso são encurtados (a tabela alternativa mantém o nome completo). */
const MAX_AXIS_LABEL = 24

interface InsightsChartProps {
  /** Resposta de GET /ranking/insights (mesma query do InsightsCard). */
  data?: RankingInsightsResponse
  isLoading?: boolean
  /** Mensagem pt-BR do erro; quando presente, mostra o estado de erro. */
  errorMessage?: string | null
  onRetry?: () => void
  isRetrying?: boolean
  /** Dados de outro período exibidos enquanto o novo resumo carrega. */
  isUpdating?: boolean
}

interface ChartView {
  key: string
  tab: string
  title: string
  description: string
  valueLabel: string
  rows: ChartRow[]
  /** Colunas extras da tabela alternativa (ex.: eventos, participantes). */
  extra?: { header: string; values: number[] }
  emptyMessage: string
  /** Série com cor de destaque por linha (ex.: período atual na comparação). */
  highlightKey?: string
}

function buildViews(stats: InsightsStats): ChartView[] {
  const events = buildEventTypeRows(stats)
  const departments = buildDepartmentRows(stats)
  const comparison = buildComparisonRows(stats)
  return [
    {
      key: 'events',
      tab: 'Eventos',
      title: 'Pontos por tipo de evento',
      description: `Pontos de ${stats.periodLabel} por tipo de evento. Ajustes e estornos podem ser negativos.`,
      valueLabel: 'Pontos',
      rows: events,
      extra: { header: 'Eventos', values: events.map((row) => row.events) },
      emptyMessage: 'Nenhum evento de pontuação no período.',
    },
    {
      key: 'categories',
      tab: 'Categorias',
      title: 'Ideias por categoria',
      description: `Ideias enviadas em ${stats.periodLabel} por categoria, da mais frequente à menos frequente.`,
      valueLabel: 'Ideias',
      rows: buildCategoryRows(stats),
      emptyMessage: 'Nenhuma ideia enviada no período.',
    },
    {
      key: 'departments',
      tab: 'Departamentos',
      title: 'Pontos por departamento',
      description: `Pontos de ${stats.periodLabel} por departamento. Por privacidade, departamentos com menos de 3 participantes são somados em "Outros departamentos".`,
      valueLabel: 'Pontos',
      rows: departments,
      extra: { header: 'Participantes', values: departments.map((row) => row.participants) },
      emptyMessage: 'Sem departamentos com participantes suficientes para exibir (mínimo de 3, por privacidade).',
    },
    {
      key: 'comparison',
      tab: 'Comparativo',
      title: 'Comparação com o período anterior',
      description: `Pontos de ${stats.periodLabel} comparados a ${stats.previousPeriod.periodLabel}.`,
      valueLabel: 'Pontos',
      rows: comparison,
      extra: { header: 'Participantes', values: comparison.map((row) => row.participants) },
      emptyMessage: 'Sem dados para comparar.',
      highlightKey: 'current',
    },
  ]
}

const tabClass =
  'min-h-11 rounded-md px-2 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary not-data-selected:hover:bg-primary-soft data-selected:bg-primary data-selected:text-surface'

/**
 * Gráficos do resumo do período (shadcn/ui chart sobre Recharts): pontos por
 * tipo de evento, ideias por categoria, pontos por departamento e comparação
 * com o período anterior, alternados por abas (Headless UI) para não empilhar
 * gráficos no mobile. Componente puro: recebe a mesma resposta do InsightsCard.
 * Cada gráfico tem título, descrição (`aria-describedby`) e uma tabela
 * visualmente oculta com os mesmos números.
 */
export function InsightsChart({
  data,
  isLoading = false,
  errorMessage = null,
  onRetry,
  isRetrying = false,
  isUpdating = false,
}: InsightsChartProps) {
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={isLoading || isUpdating}
      className="rounded-lg border border-line bg-surface p-4 sm:p-5"
    >
      <h2 id={headingId} className="flex items-center gap-2 text-lg font-semibold text-ink">
        <Icon icon={BarChartRounded} className="text-xl text-primary" />
        {INSIGHTS_CHART_TITLE}
      </h2>
      <div className="mt-3">
        <ChartBody
          data={data}
          isLoading={isLoading}
          errorMessage={errorMessage}
          onRetry={onRetry}
          isRetrying={isRetrying}
          isUpdating={isUpdating}
        />
      </div>
    </section>
  )
}

function ChartBody({ data, isLoading, errorMessage, onRetry, isRetrying, isUpdating }: InsightsChartProps) {
  if (errorMessage) {
    return (
      <ErrorState
        title="Não foi possível carregar os gráficos"
        message={`${errorMessage} O ranking continua disponível.`}
        onRetry={onRetry}
        isRetrying={isRetrying}
      />
    )
  }

  if (isLoading || !data) return <InsightsChartSkeleton />

  if (isEmptyInsightsPeriod(data.stats)) {
    return (
      <p className="rounded-md border border-dashed border-line bg-surface-muted px-4 py-6 text-center text-sm text-ink-muted">
        Sem atividade para exibir em gráfico em {data.stats.periodLabel}.
      </p>
    )
  }

  const views = buildViews(data.stats)

  return (
    <div className={isUpdating ? 'opacity-60' : undefined}>
      {isUpdating && (
        <p role="status" className="mb-2 text-sm text-ink-muted">
          Atualizando gráficos…
        </p>
      )}
      <TabGroup>
        <TabList
          aria-label="Visão do gráfico"
          className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-muted p-1"
        >
          {views.map((view) => (
            <Tab key={view.key} className={tabClass}>
              {view.tab}
            </Tab>
          ))}
        </TabList>
        <TabPanels className="mt-3">
          {views.map((view) => (
            <TabPanel key={view.key}>
              <ChartViewPanel view={view} />
            </TabPanel>
          ))}
        </TabPanels>
      </TabGroup>
    </div>
  )
}

const shortenLabel = (label: string) =>
  label.length > MAX_AXIS_LABEL ? `${label.slice(0, MAX_AXIS_LABEL - 1)}…` : label

function  ChartViewPanel({ view }: { view: ChartView }) {
  const titleId = useId()
  const descriptionId = useId()
  const hasNegative = view.rows.some((row) => row.value < 0)

  const config = {
    value: { label: view.valueLabel, color: 'var(--color-chart-1)' },
  } satisfies ChartConfig

  const barColor = (row: ChartRow) => {
    if (row.value < 0) return 'var(--color-chart-4)'
    if (view.highlightKey && row.key !== view.highlightKey) return 'var(--color-chart-5)'
    return 'var(--color-value)'
  }

  return (
    <figure aria-labelledby={titleId} aria-describedby={descriptionId} className="min-w-0">
      <figcaption>
        <span id={titleId} className="block text-sm font-semibold text-ink">
          {view.title}
        </span>
        <span id={descriptionId} className="mt-0.5 block text-xs text-ink-muted">
          {view.description}
        </span>
      </figcaption>

      {view.rows.length === 0 ? (
        <p className="mt-3 rounded-md border border-dashed border-line bg-surface-muted px-3 py-4 text-center text-sm text-ink-muted">
          {view.emptyMessage}
        </p>
      ) : (
        <>
          <ChartContainer config={config} aria-hidden="true" className="mt-3 aspect-auto h-60 w-full mb-3">
            <BarChart
              data={view.rows}
              layout="vertical"
              margin={{ top: 4, right: 48, bottom: 4, left: 4 }}
              accessibilityLayer={false}
            >
              <CartesianGrid horizontal={false} />
              <XAxis type="number" hide domain={hasNegative ? ['dataMin', 'dataMax'] : [0, 'dataMax']} />
              <YAxis
                type="category"
                dataKey="label"
                width={112}
                tickLine={false}
                axisLine={false}
                tickFormatter={shortenLabel}
              />
              {hasNegative && <ReferenceLine x={0} stroke="var(--color-line)" />}
              <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="dot" />} />
              <Bar dataKey="value" radius={4} isAnimationActive={false}>
                {view.rows.map((row) => (
                  <Cell key={row.key} fill={barColor(row)} />
                ))}
                <LabelList
                  dataKey="value"
                  position="right"
                  className="fill-ink"
                  formatter={(value: unknown) => (typeof value === 'number' ? formatPoints(value) : '')}
                />
              </Bar>
            </BarChart>
          </ChartContainer>

          <table className="sr-only">
            <caption className="text-sm mb-2">{view.title}</caption>
            <thead>
              <tr>
                <th scope="col">{view.key === 'comparison' ? 'Período' : 'Item'}</th>
                <th scope="col">{view.valueLabel}</th>
                {view.extra && <th scope="col">{view.extra.header}</th>}
              </tr>
            </thead>
            <tbody>
              {view.rows.map((row, index) => (
                <tr key={row.key}>    
                  <th scope="row">{row.label}</th>
                  <td>{formatPoints(row.value)}</td>
                  {view.extra && <td>{formatPoints(view.extra.values[index])}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </figure>
  )
}
