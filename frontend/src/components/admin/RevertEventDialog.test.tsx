import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { historyEvents } from '../../test/fixtures'
import { RevertEventDialog } from './RevertEventDialog'

function renderDialog(props: Partial<Parameters<typeof RevertEventDialog>[0]> = {}) {
  const onConfirm = vi.fn()
  const onClose = vi.fn()
  render(
    <RevertEventDialog
      event={historyEvents[0]}
      userName="Rafael Castro"
      onConfirm={onConfirm}
      onClose={onClose}
      {...props}
    />,
  )
  return { onConfirm, onClose }
}

describe('RevertEventDialog', () => {
  it('deve resumir o evento e o efeito do estorno quando abre', async () => {
    renderDialog()

    const dialog = screen.getByRole('dialog', { name: 'Estornar evento #275' })
    expect(dialog).toHaveTextContent('Ideia aprovada para avaliação')
    expect(dialog).toHaveTextContent('Será lançado um estorno de −50 pontos no mês atual.')
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Justificativa *' })).toHaveFocus())
  })

  it('deve manter a confirmação desabilitada quando a justificativa é curta', async () => {
    renderDialog()

    await userEvent.type(screen.getByRole('textbox', { name: 'Justificativa *' }), 'engano')

    expect(screen.getByRole('button', { name: 'Confirmar estorno' })).toBeDisabled()
  })

  it('deve não chamar onConfirm quando o formulário é enviado com justificativa de 9 caracteres', async () => {
    const { onConfirm } = renderDialog()
    const justification = screen.getByRole('textbox', { name: 'Justificativa *' })

    await userEvent.type(justification, '  123456789  ')
    // Envio direto do formulário (ex.: Enter num campo), sem passar pelo botão desabilitado.
    fireEvent.submit(justification.closest('form') as HTMLFormElement)

    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Confirmar estorno' })).toBeDisabled()
  })

  it('deve enviar a justificativa sem espaços nas pontas quando o usuário confirma', async () => {
    const { onConfirm } = renderDialog()

    await userEvent.type(screen.getByRole('textbox', { name: 'Justificativa *' }), ' Aprovação por engano ')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar estorno' }))

    expect(onConfirm).toHaveBeenCalledWith('Aprovação por engano')
  })

  it('deve exibir a mensagem de conflito quando o evento já foi estornado (409)', () => {
    renderDialog({ errorMessage: 'Este evento já foi estornado. O extrato foi atualizado.' })

    expect(screen.getByRole('alert')).toHaveTextContent('Este evento já foi estornado.')
  })

  it('deve mostrar "Salvando…" quando está enviando', () => {
    renderDialog({ isSubmitting: true })

    expect(screen.getByRole('button', { name: 'Salvando…' })).toBeDisabled()
  })

  it('deve chamar onClose quando o usuário cancela', async () => {
    const { onClose } = renderDialog()

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('deve omitir a ideia no resumo quando o evento não está ligado a ideia', () => {
    renderDialog({ event: historyEvents[3] })

    expect(screen.getByRole('dialog')).not.toHaveTextContent('Ideia')
  })
})
