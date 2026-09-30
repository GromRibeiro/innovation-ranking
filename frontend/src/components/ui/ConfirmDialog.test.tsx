import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

function renderDialog(props: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  render(
    <ConfirmDialog title="Rejeitar ideia?" confirmLabel="Rejeitar ideia" onConfirm={onConfirm} onCancel={onCancel} {...props}>
      <p>Não pode ser desfeito.</p>
    </ConfirmDialog>,
  )
  return { onConfirm, onCancel }
}

describe('ConfirmDialog', () => {
  it('deve focar "Cancelar" quando abre', async () => {
    renderDialog()

    expect(screen.getByRole('dialog', { name: 'Rejeitar ideia?' })).toHaveTextContent('Não pode ser desfeito.')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus())
  })

  it('deve chamar onConfirm quando o usuário confirma', async () => {
    const { onConfirm } = renderDialog()

    await userEvent.click(screen.getByRole('button', { name: 'Rejeitar ideia' }))

    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('deve chamar onCancel quando o usuário cancela', async () => {
    const { onCancel } = renderDialog()

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('deve mostrar "Salvando…" e desabilitar os botões quando está enviando', () => {
    renderDialog({ isSubmitting: true })

    expect(screen.getByRole('button', { name: 'Salvando…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
  })
})
