import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { buildHistory } from '../../test/fixtures'
import { StatementSummary } from './StatementSummary'

describe('StatementSummary', () => {
  it('deve exibir o total acumulado quando recebe o extrato', () => {
    render(<StatementSummary history={buildHistory()} />)

    expect(screen.getByText(/Total acumulado/)).toHaveTextContent('Total acumulado: 840 pontos')
  })

  it('deve listar os totais mensais em pt-BR, inclusive negativos, quando há meses com pontos', () => {
    render(<StatementSummary history={buildHistory()} />)

    const items = within(screen.getByRole('region', { name: 'Totais mensais' })).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual(['Setembro de 202670 pontos', 'Abril de 2026-200 pontos'])
  })

  it('deve avisar que não há pontuação quando não há totais mensais', () => {
    render(<StatementSummary history={buildHistory({ totalPoints: 0, monthlyTotals: [] })} />)

    expect(screen.getByText('Nenhuma pontuação registrada ainda.')).toBeInTheDocument()
  })
})
