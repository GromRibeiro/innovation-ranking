import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { historyEvents } from '../../test/fixtures'
import { StatementEventsTable } from './StatementEventsTable'

function rowOf(eventId: number) {
  return screen.getByRole('row', { name: new RegExp(`#${eventId}\\b`) })
}

describe('StatementEventsTable', () => {
  it('deve exibir o tipo em pt-BR, ideia e pontos com sinal quando lista os eventos', () => {
    render(<StatementEventsTable events={historyEvents} onRevert={vi.fn()} />)

    const row = rowOf(275)
    expect(row).toHaveTextContent('Ideia aprovada para avaliação')
    expect(row).toHaveTextContent('Criar indicadores para o atendimento ao cliente')
    expect(row).toHaveTextContent('+50')
  })

  it('deve habilitar "Estornar" quando o evento é original e não foi estornado', () => {
    render(<StatementEventsTable events={historyEvents} onRevert={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Estornar Ideia aprovada para avaliação #275' })).toBeEnabled()
  })

  it('deve marcar "estornado" e desabilitar o botão quando o evento já foi estornado', () => {
    render(<StatementEventsTable events={historyEvents} onRevert={vi.fn()} />)

    expect(screen.getByText('Estornado pelo #141')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Estornar Ideia aprovada para avaliação #138' })).toBeDisabled()
  })

  it('deve desabilitar o botão e indicar o original quando o evento é um estorno', () => {
    render(<StatementEventsTable events={historyEvents} onRevert={vi.fn()} />)

    expect(screen.getByText('Estorno do evento #138')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Estornar Estorno #141' })).toBeDisabled()
  })

  it('deve exibir a justificativa e o valor negativo quando o evento é um ajuste manual', () => {
    render(<StatementEventsTable events={historyEvents} onRevert={vi.fn()} />)

    const row = rowOf(277)
    expect(row).toHaveTextContent('Ajuste manual')
    expect(row).toHaveTextContent('Correção de pontos lançados em duplicidade')
    expect(row).toHaveTextContent('−25')
  })

  it('deve chamar onRevert com o evento quando o usuário clica em "Estornar"', async () => {
    const onRevert = vi.fn()
    render(<StatementEventsTable events={historyEvents} onRevert={onRevert} />)

    await userEvent.click(screen.getByRole('button', { name: 'Estornar Ajuste manual #277' }))

    expect(onRevert).toHaveBeenCalledWith(historyEvents[3])
  })
})
