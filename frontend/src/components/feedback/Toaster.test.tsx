import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Toaster } from './Toaster'
import type { Toast } from './toastContext'

const errorToast: Toast = { id: 7, variant: 'error', message: 'Falhou.', open: true }

describe('Toaster', () => {
  it('deve renderizar a região vazia quando não há avisos', () => {
    render(<Toaster toasts={[]} onDismiss={vi.fn()} onRemoved={vi.fn()} />)

    expect(screen.getByRole('region', { name: 'Notificações' })).toBeEmptyDOMElement()
  })

  it('deve exibir título e mensagem do aviso quando ele está aberto', async () => {
    render(<Toaster toasts={[{ id: 1, variant: 'success', message: 'Salvo.', open: true }]} onDismiss={vi.fn()} onRemoved={vi.fn()} />)

    expect(await screen.findByRole('status')).toHaveTextContent('Sucesso: Salvo.')
  })

  it('deve chamar onDismiss com o id quando o usuário fecha um aviso', async () => {
    const onDismiss = vi.fn()
    render(<Toaster toasts={[errorToast]} onDismiss={onDismiss} onRemoved={vi.fn()} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Fechar aviso' }))

    expect(onDismiss).toHaveBeenCalledWith(7)
  })

  it('deve chamar onRemoved e tirar o aviso da tela quando a animação de saída termina', async () => {
    const onRemoved = vi.fn()
    const { rerender } = render(<Toaster toasts={[errorToast]} onDismiss={vi.fn()} onRemoved={onRemoved} />)
    await screen.findByRole('alert')

    rerender(<Toaster toasts={[{ ...errorToast, open: false }]} onDismiss={vi.fn()} onRemoved={onRemoved} />)

    await waitFor(() => expect(onRemoved).toHaveBeenCalledWith(7))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
