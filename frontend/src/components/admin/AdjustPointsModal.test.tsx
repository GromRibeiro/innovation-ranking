import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AdjustPointsModal } from './AdjustPointsModal'

function renderModal(props: Partial<Parameters<typeof AdjustPointsModal>[0]> = {}) {
  const onSubmit = vi.fn()
  const onClose = vi.fn()
  render(
    <AdjustPointsModal userName="Rafael Castro" currentTotal={840} onSubmit={onSubmit} onClose={onClose} {...props} />,
  )
  return {
    onSubmit,
    onClose,
    dialog: screen.getByRole('dialog', { name: 'Ajustar pontos de Rafael Castro' }),
    amount: screen.getByRole('spinbutton', { name: 'Quantidade de pontos *' }),
    justification: screen.getByRole('textbox', { name: 'Justificativa *' }),
    submit: () => screen.getByRole('button', { name: /Confirmar ajuste|Salvando…/ }),
  }
}

describe('AdjustPointsModal', () => {
  it('deve abrir como diálogo modal com foco no valor quando renderizado', async () => {
    const { dialog, amount } = renderModal()

    expect(dialog).toHaveAttribute('aria-modal', 'true')
    await waitFor(() => expect(amount).toHaveFocus())
    expect(screen.getByRole('radio', { name: 'Adicionar' })).toBeChecked()
  })

  it('deve manter o envio desabilitado quando a justificativa tem menos de 10 caracteres', async () => {
    const { amount, justification, submit } = renderModal()

    await userEvent.type(amount, '25')
    await userEvent.type(justification, 'curta')

    expect(submit()).toBeDisabled()
    expect(screen.getByText('A justificativa precisa de pelo menos 10 caracteres (faltam 5).')).toBeInTheDocument()
    expect(screen.getByText('5/1.000')).toBeInTheDocument()
  })

  it('deve não chamar onSubmit quando o formulário é enviado com justificativa curta', async () => {
    const { amount, justification, onSubmit } = renderModal()

    await userEvent.type(justification, 'curta')
    await userEvent.type(amount, '25')
    // Envio direto do formulário, sem passar pelo botão desabilitado.
    fireEvent.submit(amount.closest('form') as HTMLFormElement)

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Ajustar pontos de Rafael Castro' })).toBeInTheDocument()
  })

  it('deve manter o envio desabilitado quando a justificativa tem 9 caracteres cercados de espaços', async () => {
    const { amount, justification, submit } = renderModal()

    await userEvent.type(amount, '25')
    await userEvent.type(justification, '   123456789   ')

    expect(submit()).toBeDisabled()
    expect(screen.getByText('A justificativa precisa de pelo menos 10 caracteres (faltam 1).')).toBeInTheDocument()
  })

  it('deve habilitar o envio quando a justificativa tem exatamente 10 caracteres após trim', async () => {
    const { amount, justification, submit, onSubmit } = renderModal()

    await userEvent.type(amount, '25')
    await userEvent.type(justification, '  1234567890  ')
    await userEvent.click(submit())

    expect(onSubmit).toHaveBeenCalledWith({ points: 25, justification: '1234567890' })
  })

  it('deve habilitar o envio quando valor e justificativa são válidos', async () => {
    const { amount, justification, submit } = renderModal()

    await userEvent.type(amount, '25')
    await userEvent.type(justification, 'Bônus por mentoria')

    expect(submit()).toBeEnabled()
  })

  it('deve enviar pontos negativos quando a operação é "Remover"', async () => {
    const { amount, justification, submit, onSubmit } = renderModal()

    await userEvent.click(screen.getByRole('radio', { name: 'Remover' }))
    await userEvent.type(amount, '25')
    await userEvent.type(justification, '  Correção de duplicidade  ')
    await userEvent.click(submit())

    expect(onSubmit).toHaveBeenCalledWith({ points: -25, justification: 'Correção de duplicidade' })
  })

  it('deve mostrar a prévia do efeito com o novo total quando o valor é informado', async () => {
    const { amount } = renderModal()

    await userEvent.click(screen.getByRole('radio', { name: 'Remover' }))
    await userEvent.type(amount, '40')

    const preview = screen.getByRole('region', { name: 'Prévia do ajuste' })
    expect(preview).toHaveTextContent('Lançamento de −40 pontos para Rafael Castro.')
    expect(preview).toHaveTextContent('Total acumulado: 840 pontos → 800 pontos.')
  })

  it('deve bloquear o envio e explicar o limite quando o valor passa de 10000', async () => {
    const { amount, justification, submit } = renderModal()

    await userEvent.type(amount, '10001')
    await userEvent.type(justification, 'Valor fora do limite')

    expect(amount).toHaveAttribute('aria-invalid', 'true')
    expect(amount).toHaveAccessibleDescription('Informe um número inteiro entre 1 e 10.000.')
    expect(submit()).toBeDisabled()
  })

  it('deve exibir o erro da API como alerta quando recebe errorMessage', () => {
    const { dialog } = renderModal({
      errorMessage: 'Administradores não participam do ranking e não recebem pontos.',
    })

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Administradores não participam do ranking')
  })

  it('deve mostrar "Salvando…" e bloquear o fechamento quando está enviando', async () => {
    const { submit, onClose } = renderModal({ isSubmitting: true })

    await userEvent.keyboard('{Escape}')

    expect(submit()).toHaveTextContent('Salvando…')
    expect(submit()).toBeDisabled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('deve chamar onClose quando o usuário pressiona Esc', async () => {
    const { onClose } = renderModal()

    await userEvent.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('deve omitir o novo total quando o total atual não é informado', async () => {
    const { amount } = renderModal({ currentTotal: undefined })

    await userEvent.type(amount, '10')

    expect(screen.getByRole('region', { name: 'Prévia do ajuste' })).not.toHaveTextContent('Total acumulado')
  })
})
