import { Tab, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react'
import CalendarMonthRounded from '@mui/icons-material/CalendarMonthRounded'
import HistoryRounded from '@mui/icons-material/HistoryRounded'
import TodayRounded from '@mui/icons-material/TodayRounded'
import type { SvgIconComponent } from '@mui/icons-material'
import { useId } from 'react'
import { formatMonthYear } from '../../lib/format'
import {
  getPastMonths,
  getYearOptions,
  isSameMonth,
  type RankingFilter,
  type RankingFilterKind,
} from '../../lib/period'
import type { MonthKey, RankingPeriods } from '../../services/api'
import { Icon } from '../ui/Icon'

interface PeriodFilterProps {
  value: RankingFilter
  /** Períodos com dados (GET /ranking/periods). `undefined` enquanto carrega. */
  periods?: RankingPeriods
  onChange: (filter: RankingFilter) => void
}

const TABS: { kind: RankingFilterKind; label: string; icon: SvgIconComponent }[] = [
  { kind: 'current', label: 'Mês atual', icon: TodayRounded },
  { kind: 'past', label: 'Meses anteriores', icon: HistoryRounded },
  { kind: 'year', label: 'Anual', icon: CalendarMonthRounded },
]

export const NO_PAST_MONTHS_MESSAGE = 'Ainda não há meses anteriores com pontuação.'

const monthValue = ({ year, month }: MonthKey) => `${year}-${month}`

const selectClass =
  'mt-1 block min-h-11 w-full rounded-md border border-line bg-surface px-3 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 sm:w-64'

const tabClass =
  'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 not-data-selected:hover:bg-primary-soft data-selected:bg-primary data-selected:text-surface sm:flex-row sm:gap-1.5 sm:px-4'

/**
 * Filtro de período: abas "Mês atual", "Meses anteriores" e "Anual" (Tabs do
 * Headless UI, controladas pelo `value`: setas navegam com wrap e pulam abas
 * desabilitadas, ativação automática). Mês e ano usam `<select>` nativo: no
 * mobile o seletor do sistema é mais confortável que uma lista customizada.
 * Componente controlado e puro: não busca dados nem lê a URL.
 */
export function PeriodFilter({ value, periods, onChange }: PeriodFilterProps) {
  const hintId = `${useId()}-hint`

  const pastMonths = periods ? getPastMonths(periods) : []
  if (value.kind === 'past' && !pastMonths.some((key) => isSameMonth(key, value))) {
    pastMonths.unshift({ year: value.year, month: value.month })
  }
  const hasNoPastMonths = periods !== undefined && pastMonths.length === 0

  const selectedYear = value.kind === 'year' ? (value.year ?? periods?.current.year) : undefined
  const yearOptions = periods ? getYearOptions(periods) : []
  if (selectedYear !== undefined && !yearOptions.includes(selectedYear)) {
    yearOptions.unshift(selectedYear)
  }

  const isTabDisabled = (kind: RankingFilterKind) => kind === 'past' && pastMonths.length === 0

  const selectTab = (kind: RankingFilterKind) => {
    if (kind === value.kind || isTabDisabled(kind)) return
    if (kind === 'current') onChange({ kind: 'current' })
    if (kind === 'past') onChange({ kind: 'past', ...pastMonths[0] })
    if (kind === 'year') onChange({ kind: 'year' })
  }

  const renderPanel = (kind: RankingFilterKind) => {
    if (kind === 'current') {
      return (
        <p className="text-sm text-ink-muted">
          {periods
            ? `Pontuação acumulada em ${formatMonthYear(periods.current)}.`
            : 'Pontuação acumulada no mês corrente.'}
        </p>
      )
    }

    if (kind === 'past') {
      // Só o painel selecionado é montado; a guarda estreita o tipo de `value`.
      if (value.kind !== 'past') return null
      return (
        <label className="block text-sm font-medium text-ink">
          Mês
          <select
            className={selectClass}
            value={monthValue(value)}
            onChange={(event) => {
              const [year, month] = event.target.value.split('-').map(Number)
              onChange({ kind: 'past', year, month })
            }}
          >
            {pastMonths.map((key) => (
              <option key={monthValue(key)} value={monthValue(key)}>
                {formatMonthYear(key)}
              </option>
            ))}
          </select>
        </label>
      )
    }

    return (
      <label className="block text-sm font-medium text-ink">
        Ano
        <select
          className={selectClass}
          value={selectedYear ?? ''}
          disabled={yearOptions.length === 0}
          onChange={(event) => onChange({ kind: 'year', year: Number(event.target.value) })}
        >
          {yearOptions.length === 0 && <option value="">Carregando anos…</option>}
          {yearOptions.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </label>
    )
  }

  return (
    <TabGroup
      selectedIndex={TABS.findIndex((tab) => tab.kind === value.kind)}
      onChange={(index) => selectTab(TABS[index].kind)}
      className="space-y-3"
    >
      <TabList
        aria-label="Período do ranking"
        className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-surface-muted p-1 sm:inline-grid"
      >
        {TABS.map((tab) => (
          <Tab
            key={tab.kind}
            disabled={isTabDisabled(tab.kind)}
            aria-describedby={tab.kind === 'past' && hasNoPastMonths ? hintId : undefined}
            className={tabClass}
          >
            <Icon icon={tab.icon} className="text-lg" />
            <span>{tab.label}</span>
          </Tab>
        ))}
      </TabList>

      {hasNoPastMonths && (
        <p id={hintId} className="text-sm text-ink-muted">
          {NO_PAST_MONTHS_MESSAGE}
        </p>
      )}

      <TabPanels>
        {TABS.map((tab) => (
          <TabPanel key={tab.kind} className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            {renderPanel(tab.kind)}
          </TabPanel>
        ))}
      </TabPanels>
    </TabGroup>
  )
}
