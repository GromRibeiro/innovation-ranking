import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { RankingFilter } from '../../lib/period'
import type { RankingPeriods } from '../../services/api'
import { onlyCurrentPeriods, periodsFixture } from '../../test/fixtures'
import { PeriodFilter } from './PeriodFilter'

/** `null` simula os períodos ainda carregando (prop `periods` indefinida). */
function renderFilter(value: RankingFilter, periods: RankingPeriods | null = periodsFixture) {
  const onChange = vi.fn()
  render(<PeriodFilter value={value} periods={periods ?? undefined} onChange={onChange} />)
  return { onChange }
}

const optionLabels = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map((option) => option.textContent)

describe('PeriodFilter', () => {
  describe('abas', () => {
    it('deve renderizar as três abas em uma tablist quando montado', () => {
      renderFilter({ kind: 'current' })

      const tablist = screen.getByRole('tablist', { name: 'Período do ranking' })
      expect(within(tablist).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Mês atual',
        'Meses anteriores',
        'Anual',
      ])
    })

    it('deve marcar somente a aba do valor atual com aria-selected quando o filtro é anual', () => {
      renderFilter({ kind: 'year', year: 2025 })

      expect(screen.getByRole('tab', { name: 'Anual' })).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByRole('tab', { name: 'Mês atual' })).toHaveAttribute('aria-selected', 'false')
      expect(screen.getByRole('tab', { name: 'Meses anteriores' })).toHaveAttribute(
        'aria-selected',
        'false',
      )
    })

    it('deve ligar o painel à aba selecionada quando renderizado', () => {
      renderFilter({ kind: 'current' })

      expect(screen.getByRole('tabpanel', { name: 'Mês atual' })).toHaveTextContent(
        'Pontuação acumulada em Setembro de 2026.',
      )
    })

    it('deve emitir o mês anterior mais recente quando o usuário clica em "Meses anteriores"', async () => {
      const { onChange } = renderFilter({ kind: 'current' })

      await userEvent.click(screen.getByRole('tab', { name: 'Meses anteriores' }))

      expect(onChange).toHaveBeenCalledWith({ kind: 'past', year: 2026, month: 8 })
    })

    it('deve emitir o filtro anual do ano atual quando o usuário clica em "Anual"', async () => {
      const { onChange } = renderFilter({ kind: 'current' })

      await userEvent.click(screen.getByRole('tab', { name: 'Anual' }))

      expect(onChange).toHaveBeenCalledWith({ kind: 'year' })
    })

    it('deve emitir o mês atual quando o usuário clica em "Mês atual" a partir de outro filtro', async () => {
      const { onChange } = renderFilter({ kind: 'past', year: 2026, month: 7 })

      await userEvent.click(screen.getByRole('tab', { name: 'Mês atual' }))

      expect(onChange).toHaveBeenCalledWith({ kind: 'current' })
    })

    it('deve não emitir onChange quando o usuário clica na aba já selecionada', async () => {
      const { onChange } = renderFilter({ kind: 'current' })

      await userEvent.click(screen.getByRole('tab', { name: 'Mês atual' }))

      expect(onChange).not.toHaveBeenCalled()
    })

    it('deve mover o foco e selecionar a próxima aba quando o usuário pressiona seta para a direita', async () => {
      const { onChange } = renderFilter({ kind: 'current' })
      screen.getByRole('tab', { name: 'Mês atual' }).focus()

      await userEvent.keyboard('{ArrowRight}')

      expect(screen.getByRole('tab', { name: 'Meses anteriores' })).toHaveFocus()
      expect(onChange).toHaveBeenCalledWith({ kind: 'past', year: 2026, month: 8 })
    })

    it('deve voltar para a última aba quando o usuário pressiona seta para a esquerda na primeira', async () => {
      const { onChange } = renderFilter({ kind: 'current' })
      screen.getByRole('tab', { name: 'Mês atual' }).focus()

      await userEvent.keyboard('{ArrowLeft}')

      expect(screen.getByRole('tab', { name: 'Anual' })).toHaveFocus()
      expect(onChange).toHaveBeenCalledWith({ kind: 'year' })
    })

    it('deve pular a aba desabilitada quando navega com as setas sem meses anteriores', async () => {
      const { onChange } = renderFilter({ kind: 'current' }, onlyCurrentPeriods)
      screen.getByRole('tab', { name: 'Mês atual' }).focus()

      await userEvent.keyboard('{ArrowRight}')

      expect(screen.getByRole('tab', { name: 'Anual' })).toHaveFocus()
      expect(onChange).toHaveBeenCalledWith({ kind: 'year' })
    })

    it('deve ignorar outras teclas quando o foco está numa aba', async () => {
      const { onChange } = renderFilter({ kind: 'current' })
      screen.getByRole('tab', { name: 'Mês atual' }).focus()

      await userEvent.keyboard('{Enter}')

      expect(onChange).not.toHaveBeenCalled()
    })
  })

  describe('meses anteriores', () => {
    it('deve listar os meses com dados em pt-BR excluindo o mês atual quando a aba está ativa', () => {
      renderFilter({ kind: 'past', year: 2026, month: 8 })

      const select = screen.getByRole('combobox', { name: 'Mês' })
      expect(optionLabels(select)).toEqual([
        'Agosto de 2026',
        'Julho de 2026',
        'Novembro de 2025',
        'Outubro de 2025',
      ])
      expect(within(select).queryByRole('option', { name: 'Setembro de 2026' })).not.toBeInTheDocument()
    })

    it('deve selecionar o mês do valor quando o filtro é um mês anterior', () => {
      renderFilter({ kind: 'past', year: 2025, month: 11 })

      expect(screen.getByRole('combobox', { name: 'Mês' })).toHaveDisplayValue('Novembro de 2025')
    })

    it('deve emitir ano e mês quando o usuário escolhe outro mês', async () => {
      const { onChange } = renderFilter({ kind: 'past', year: 2026, month: 8 })

      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Mês' }), 'Outubro de 2025')

      expect(onChange).toHaveBeenCalledWith({ kind: 'past', year: 2025, month: 10 })
    })

    it('deve incluir o mês do valor quando ele não tem dados (ex.: vindo da URL)', () => {
      renderFilter({ kind: 'past', year: 2025, month: 12 })

      const select = screen.getByRole('combobox', { name: 'Mês' })
      expect(select).toHaveDisplayValue('Dezembro de 2025')
      expect(optionLabels(select)[0]).toBe('Dezembro de 2025')
    })

    it('deve desabilitar a aba e explicar o motivo quando não há meses anteriores', () => {
      renderFilter({ kind: 'current' }, onlyCurrentPeriods)

      const tab = screen.getByRole('tab', { name: 'Meses anteriores' })
      expect(tab).toBeDisabled()
      expect(tab).toHaveAccessibleDescription('Ainda não há meses anteriores com pontuação.')
    })

    it('deve não emitir onChange quando clica na aba desabilitada sem meses anteriores', async () => {
      const { onChange } = renderFilter({ kind: 'current' }, onlyCurrentPeriods)

      await userEvent.click(screen.getByRole('tab', { name: 'Meses anteriores' }))

      expect(onChange).not.toHaveBeenCalled()
    })

    it('deve desabilitar a aba sem mensagem de vazio quando os períodos ainda estão carregando', () => {
      renderFilter({ kind: 'current' }, null)

      expect(screen.getByRole('tab', { name: 'Meses anteriores' })).toBeDisabled()
      expect(screen.queryByText('Ainda não há meses anteriores com pontuação.')).not.toBeInTheDocument()
      expect(screen.getByRole('tabpanel')).toHaveTextContent('Pontuação acumulada no mês corrente.')
    })
  })

  describe('anual', () => {
    it('deve listar os anos disponíveis do mais recente ao mais antigo quando a aba está ativa', () => {
      renderFilter({ kind: 'year', year: 2025 })

      const select = screen.getByRole('combobox', { name: 'Ano' })
      expect(optionLabels(select)).toEqual(['2026', '2025'])
      expect(select).toHaveDisplayValue('2025')
    })

    it('deve selecionar o ano atual quando o filtro anual não tem ano', () => {
      renderFilter({ kind: 'year' })

      expect(screen.getByRole('combobox', { name: 'Ano' })).toHaveDisplayValue('2026')
    })

    it('deve emitir o ano escolhido quando o usuário troca o ano', async () => {
      const { onChange } = renderFilter({ kind: 'year' })

      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Ano' }), '2025')

      expect(onChange).toHaveBeenCalledWith({ kind: 'year', year: 2025 })
    })

    it('deve incluir o ano do valor quando ele não está na lista', () => {
      renderFilter({ kind: 'year', year: 2020 })

      expect(optionLabels(screen.getByRole('combobox', { name: 'Ano' }))).toEqual(['2020', '2026', '2025'])
    })

    it('deve exibir o select desabilitado quando os períodos ainda estão carregando', () => {
      renderFilter({ kind: 'year' }, null)

      const select = screen.getByRole('combobox', { name: 'Ano' })
      expect(select).toBeDisabled()
      expect(select).toHaveDisplayValue('Carregando anos…')
    })
  })
})
