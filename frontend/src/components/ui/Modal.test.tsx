import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

function Harness({ closeDisabled = false, useInitialRef = false }: { closeDisabled?: boolean; useInitialRef?: boolean }) {
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      {open && (
        <Modal
          title="Título do modal"
          description="Descrição do modal"
          onClose={() => setOpen(false)}
          closeDisabled={closeDisabled}
          initialFocusRef={useInitialRef ? inputRef : undefined}
        >
          <label>
            Campo
            <input ref={inputRef} />
          </label>
          <button type="button">Último</button>
        </Modal>
      )}
    </>
  )
}

async function openHarness(props: { closeDisabled?: boolean; useInitialRef?: boolean } = {}) {
  render(<Harness {...props} />)
  const trigger = screen.getByRole('button', { name: 'Abrir' })
  await userEvent.click(trigger)
  const dialog = await screen.findByRole('dialog', { name: 'Título do modal' })
  return { trigger, dialog }
}

describe('Modal', () => {
  it('deve expor role dialog com aria-modal, título e descrição quando aberto', async () => {
    const { dialog } = await openHarness()

    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleDescription('Descrição do modal')
  })

  it('deve levar o foco para dentro do diálogo quando não há foco inicial definido', async () => {
    const { dialog } = await openHarness()

    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
  })

  it('deve focar o elemento indicado quando initialFocusRef é informado', async () => {
    await openHarness({ useInitialRef: true })

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Campo' })).toHaveFocus())
  })

  it('deve fechar e devolver o foco ao gatilho quando o usuário pressiona Esc', async () => {
    const { trigger } = await openHarness({ useInitialRef: true })
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Campo' })).toHaveFocus())

    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('deve ignorar Esc quando o fechamento está bloqueado', async () => {
    await openHarness({ closeDisabled: true, useInitialRef: true })
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Campo' })).toHaveFocus())

    await userEvent.keyboard('{Escape}')

    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('deve desabilitar o botão "Fechar" quando o fechamento está bloqueado', async () => {
    await openHarness({ closeDisabled: true })

    expect(screen.getByRole('button', { name: 'Fechar' })).toBeDisabled()
  })

  it('deve manter o foco dentro do modal quando o usuário navega com Tab a partir do último elemento', async () => {
    const { dialog } = await openHarness()
    screen.getByRole('button', { name: 'Último' }).focus()

    await userEvent.tab()

    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
    expect(screen.getByRole('button', { name: 'Abrir', hidden: true })).not.toHaveFocus()
  })

  it('deve fechar quando o usuário clica fora do painel', async () => {
    await openHarness()

    await userEvent.click(document.body)

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('deve fechar quando o usuário clica no botão "Fechar"', async () => {
    const onClose = vi.fn()
    render(
      <Modal title="X" onClose={onClose}>
        <p>conteúdo</p>
      </Modal>,
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Fechar' }))

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
