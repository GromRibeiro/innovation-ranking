import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useToast } from '../../hooks/useToast'
import { MAX_TOASTS, ToastProvider } from './ToastProvider'

function Trigger() {
  const toast = useToast()
  return (
    <>
      <button type="button" onClick={() => toast.success('Ajuste salvo.')}>
        sucesso
      </button>
      <button type="button" onClick={() => toast.error('Falha ao salvar.')}>
        erro
      </button>
      <button type="button" onClick={() => toast.info('Nada mudou.')}>
        info
      </button>
    </>
  )
}

function renderProvider() {
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  )
  return screen.getByRole('region', { name: 'Notificações' })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('ToastProvider', () => {
  it('deve anunciar sucesso com role="status" quando toast.success é chamado', async () => {
    const region = renderProvider()

    await userEvent.click(screen.getByRole('button', { name: 'sucesso' }))

    expect(within(region).getByRole('status')).toHaveTextContent('Sucesso: Ajuste salvo.')
  })

  it('deve anunciar erro com role="alert" quando toast.error é chamado', async () => {
    const region = renderProvider()

    await userEvent.click(screen.getByRole('button', { name: 'erro' }))

    expect(within(region).getByRole('alert')).toHaveTextContent('Erro: Falha ao salvar.')
  })

  it('deve usar role="status" quando o aviso é informativo', async () => {
    const region = renderProvider()

    await userEvent.click(screen.getByRole('button', { name: 'info' }))

    expect(within(region).getByRole('status')).toHaveTextContent('Aviso: Nada mudou.')
  })

  it('deve remover o aviso quando o usuário clica em "Fechar aviso"', async () => {
    const region = renderProvider()
    await userEvent.click(screen.getByRole('button', { name: 'sucesso' }))

    await userEvent.click(within(region).getByRole('button', { name: 'Fechar aviso' }))

    await waitFor(() => expect(within(region).queryByRole('status')).not.toBeInTheDocument())
  })

  it('deve remover o aviso de sucesso automaticamente quando passam 5 segundos', () => {
    vi.useFakeTimers()
    const region = renderProvider()
    act(() => screen.getByRole('button', { name: 'sucesso' }).click())

    act(() => vi.advanceTimersByTime(5000))
    // Animação de saída (Transition) roda nos próximos frames.
    act(() => vi.advanceTimersByTime(100))

    expect(within(region).queryByRole('status')).not.toBeInTheDocument()
  })

  it('deve manter o erro na tela por mais tempo quando o aviso de sucesso já teria sumido', () => {
    vi.useFakeTimers()
    const region = renderProvider()
    act(() => screen.getByRole('button', { name: 'erro' }).click())

    act(() => vi.advanceTimersByTime(5000))

    expect(within(region).getByRole('alert')).toBeInTheDocument()
  })

  it('deve manter no máximo 4 avisos quando muitos são disparados', async () => {
    const region = renderProvider()

    for (let index = 0; index < MAX_TOASTS + 2; index += 1) {
      await userEvent.click(screen.getByRole('button', { name: 'sucesso' }))
    }

    await waitFor(() => expect(within(region).getAllByRole('status')).toHaveLength(MAX_TOASTS))
  })
})
