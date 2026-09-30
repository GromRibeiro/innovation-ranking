import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AuditLogFilters } from './AuditLogFilters'
import { EMPTY_AUDIT_FILTERS } from './auditFilters'

describe('AuditLogFilters', () => {
  it('deve listar as ações em pt-BR quando renderizado', () => {
    render(<AuditLogFilters value={EMPTY_AUDIT_FILTERS} onChange={vi.fn()} />)

    const options = screen.getAllByRole('option').map((option) => option.textContent)
    expect(options).toEqual([
      'Todas as ações',
      'Ajuste de pontos',
      'Estorno de pontos',
      'Alteração de peso',
      'Mudança de status de ideia',
    ])
  })

  it('deve emitir a ação escolhida quando o usuário filtra por ação', async () => {
    const onChange = vi.fn()
    render(<AuditLogFilters value={EMPTY_AUDIT_FILTERS} onChange={onChange} />)

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Ação' }), 'SCORE_REVERSAL')

    expect(onChange).toHaveBeenCalledWith({ action: 'SCORE_REVERSAL', from: '', to: '' })
  })

  it('deve emitir a data inicial quando o usuário preenche "De"', async () => {
    const onChange = vi.fn()
    render(<AuditLogFilters value={EMPTY_AUDIT_FILTERS} onChange={onChange} />)

    await userEvent.type(screen.getByLabelText('De'), '2026-09-01')

    expect(onChange).toHaveBeenLastCalledWith({ action: '', from: '2026-09-01', to: '' })
  })

  it('deve emitir a data final quando o usuário preenche "Até"', async () => {
    const onChange = vi.fn()
    render(<AuditLogFilters value={EMPTY_AUDIT_FILTERS} onChange={onChange} />)

    await userEvent.type(screen.getByLabelText('Até'), '2026-09-30')

    expect(onChange).toHaveBeenLastCalledWith({ action: '', from: '', to: '2026-09-30' })
  })

  it('deve exibir o erro do período e marcar as datas como inválidas quando recebe error', () => {
    render(
      <AuditLogFilters
        value={{ action: '', from: '2026-10-01', to: '2026-09-01' }}
        onChange={vi.fn()}
        error="A data inicial deve ser anterior ou igual à data final."
      />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('A data inicial deve ser anterior ou igual à data final.')
    expect(screen.getByLabelText('De')).toHaveAttribute('aria-invalid', 'true')
  })

  it('deve limpar todos os filtros quando o usuário clica em "Limpar filtros"', async () => {
    const onChange = vi.fn()
    render(<AuditLogFilters value={{ action: 'SCORE_ADJUSTMENT', from: '2026-09-01', to: '' }} onChange={onChange} />)

    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))

    expect(onChange).toHaveBeenCalledWith(EMPTY_AUDIT_FILTERS)
  })

  it('deve desabilitar "Limpar filtros" quando nenhum filtro está ativo', () => {
    render(<AuditLogFilters value={EMPTY_AUDIT_FILTERS} onChange={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Limpar filtros' })).toBeDisabled()
  })
})
