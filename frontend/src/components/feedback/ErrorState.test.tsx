import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ErrorState } from './ErrorState'

describe('ErrorState', () => {
  it('deve exibir título padrão e mensagem como alerta quando renderizado', () => {
    render(<ErrorState message="Erro interno do servidor." />)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Algo deu errado')
    expect(alert).toHaveTextContent('Erro interno do servidor.')
  })

  it('deve chamar onRetry quando o usuário clica em "Tentar novamente"', async () => {
    const onRetry = vi.fn()
    render(<ErrorState title="Falhou" message="x" onRetry={onRetry} />)

    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('deve desabilitar o botão quando já está tentando novamente', () => {
    render(<ErrorState message="x" onRetry={vi.fn()} isRetrying />)

    expect(screen.getByRole('button', { name: 'Tentando novamente…' })).toBeDisabled()
  })

  it('deve omitir o botão quando onRetry não é informado', () => {
    render(<ErrorState message="x" />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
