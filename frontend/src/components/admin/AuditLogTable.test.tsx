import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { auditLogsItems } from '../../test/fixtures'
import { AuditLogTable } from './AuditLogTable'

describe('AuditLogTable', () => {
  it('deve exibir as colunas de data, ator, ação, alvo, justificativa e detalhes quando renderizada', () => {
    render(<AuditLogTable logs={auditLogsItems} />)

    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent)
    expect(headers).toEqual(['Data/hora', 'Ator', 'Ação', 'Alvo', 'Justificativa', 'Detalhes'])
  })

  it('deve traduzir a ação e descrever alvo e payload quando o registro é um ajuste', () => {
    render(<AuditLogTable logs={auditLogsItems} />)

    const row = screen.getByRole('row', { name: /Ajuste de pontos/ })
    expect(row).toHaveTextContent('Administrador do Programa')
    expect(row).toHaveTextContent('Usuário #5')
    expect(row).toHaveTextContent('Correção de pontos lançados em duplicidade')
    expect(row).toHaveTextContent('−25 pontos · evento #277')
  })

  it('deve descrever o peso anterior e o novo quando o registro é alteração de peso', () => {
    render(<AuditLogTable logs={auditLogsItems} />)

    const row = screen.getByRole('row', { name: /Alteração de peso/ })
    expect(row).toHaveTextContent('Regra de pontuação #2')
    expect(row).toHaveTextContent('Ideia aprovada para avaliação: 50 → 60 pontos')
  })

  it('deve manter a ordem recebida da API quando lista os registros', () => {
    render(<AuditLogTable logs={auditLogsItems} />)

    const actions = screen.getAllByRole('rowheader').map((cell) => cell.textContent)
    expect(actions).toEqual(['Ação: Estorno de pontos', 'Ação: Ajuste de pontos', 'Ação: Alteração de peso'])
  })
})
