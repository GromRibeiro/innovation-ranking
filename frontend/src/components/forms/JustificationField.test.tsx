import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { JustificationField } from './JustificationField'

function Controlled({ initial = '', showError = false }: { initial?: string; showError?: boolean }) {
  const [value, setValue] = useState(initial)
  return <JustificationField value={value} onChange={setValue} showError={showError} />
}

describe('JustificationField', () => {
  it('deve informar quantos caracteres faltam quando está vazio', () => {
    render(<Controlled />)

    const field = screen.getByRole('textbox', { name: 'Justificativa *' })
    expect(field).toHaveAccessibleDescription(
      'A justificativa precisa de pelo menos 10 caracteres (faltam 10). 0 de 1000 caracteres',
    )
  })

  it('deve atualizar o contador quando o usuário digita', async () => {
    render(<Controlled />)

    await userEvent.type(screen.getByRole('textbox', { name: 'Justificativa *' }), 'Correção')

    expect(screen.getByText('8/1.000')).toBeInTheDocument()
    expect(screen.getByText('A justificativa precisa de pelo menos 10 caracteres (faltam 2).')).toBeInTheDocument()
  })

  it('deve ignorar espaços nas pontas quando conta os caracteres', () => {
    render(<Controlled initial="   curta    " />)

    expect(screen.getByText('5/1.000')).toBeInTheDocument()
  })

  it('deve indicar justificativa válida quando atinge 10 caracteres', async () => {
    render(<Controlled />)

    await userEvent.type(screen.getByRole('textbox', { name: 'Justificativa *' }), 'Correção ok')

    expect(screen.getByText('Justificativa válida.')).toBeInTheDocument()
  })

  it('deve marcar o campo como inválido quando showError está ativo e o texto é curto', () => {
    render(<Controlled initial="curta" showError />)

    expect(screen.getByRole('textbox', { name: 'Justificativa *' })).toHaveAttribute('aria-invalid', 'true')
  })
})
