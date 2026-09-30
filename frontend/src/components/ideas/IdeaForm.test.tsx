import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { IdeaForm } from './IdeaForm'

function fields() {
  return {
    title: screen.getByRole('textbox', { name: 'Título *' }),
    description: screen.getByRole('textbox', { name: 'Descrição *' }),
    submit: screen.getByRole('button', { name: 'Enviar ideia' }),
  }
}

describe('IdeaForm', () => {
  it('deve mostrar os contadores com os limites do backend quando renderizado', () => {
    render(<IdeaForm onSubmit={vi.fn()} />)

    expect(fields().title).toHaveAccessibleDescription(/0 de 200 caracteres/)
    expect(fields().description).toHaveAccessibleDescription(/0 de 5000 caracteres/)
  })

  it('deve exibir erros e focar o título quando o envio é feito com campos vazios', async () => {
    const onSubmit = vi.fn()
    render(<IdeaForm onSubmit={onSubmit} />)

    await userEvent.click(fields().submit)

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByText('Informe o título da ideia.')).toBeInTheDocument()
    expect(screen.getByText('Descreva a ideia.')).toBeInTheDocument()
    expect(fields().title).toHaveFocus()
    expect(fields().title).toHaveAttribute('aria-invalid', 'true')
  })

  it('deve focar a descrição quando só ela é inválida', async () => {
    render(<IdeaForm onSubmit={vi.fn()} />)
    await userEvent.type(fields().title, 'Chatbot')
    await userEvent.type(fields().description, 'curta')

    await userEvent.click(fields().submit)

    expect(screen.getByText('A descrição precisa de pelo menos 10 caracteres.')).toBeInTheDocument()
    expect(fields().description).toHaveFocus()
  })

  it('deve mostrar o erro do título quando o usuário sai do campo com texto curto', async () => {
    render(<IdeaForm onSubmit={vi.fn()} />)

    await userEvent.type(fields().title, 'ab')
    await userEvent.tab()

    expect(screen.getByText('O título precisa de pelo menos 3 caracteres.')).toBeInTheDocument()
  })

  it('deve enviar os valores e limpar o formulário quando os dados são válidos e o envio tem sucesso', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(<IdeaForm onSubmit={onSubmit} />)
    await userEvent.type(fields().title, 'Chatbot para onboarding')
    await userEvent.type(fields().description, 'Assistente para novos colaboradores.')

    await userEvent.click(fields().submit)

    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Chatbot para onboarding',
      description: 'Assistente para novos colaboradores.',
    })
    expect(fields().title).toHaveValue('')
    expect(fields().description).toHaveValue('')
  })

  it('deve manter os valores quando o envio falha', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('falhou'))
    render(<IdeaForm onSubmit={onSubmit} />)
    await userEvent.type(fields().title, 'Chatbot para onboarding')
    await userEvent.type(fields().description, 'Assistente para novos colaboradores.')

    await userEvent.click(fields().submit)

    expect(fields().title).toHaveValue('Chatbot para onboarding')
  })

  it('deve mostrar "Enviando…" e desabilitar os campos quando está enviando', () => {
    render(<IdeaForm onSubmit={vi.fn()} isSubmitting />)

    expect(screen.getByRole('button', { name: 'Enviando…' })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Título *' })).toBeDisabled()
  })
})
