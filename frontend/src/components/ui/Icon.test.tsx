import CloseRounded from '@mui/icons-material/CloseRounded'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Icon } from './Icon'

describe('Icon', () => {
  it('deve ficar fora da árvore de acessibilidade quando renderizado', () => {
    render(
      <button type="button">
        <Icon icon={CloseRounded} className="text-lg text-primary" />
        Fechar
      </button>,
    )

    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('deve não acrescentar texto ao rótulo quando usado ao lado de um texto', () => {
    render(
      <p>
        <Icon icon={CloseRounded} />
        Aviso
      </p>,
    )

    expect(screen.getByText('Aviso')).toHaveTextContent(/^Aviso$/)
  })
})
