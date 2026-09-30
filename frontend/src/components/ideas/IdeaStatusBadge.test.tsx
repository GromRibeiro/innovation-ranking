import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { IdeaStatusBadge } from './IdeaStatusBadge'

describe('IdeaStatusBadge', () => {
  it.each([
    ['SUBMITTED', 'Enviada'],
    ['APPROVED_FOR_EVALUATION', 'Aprovada para avaliação'],
    ['IMPLEMENTED', 'Implementada'],
    ['REJECTED', 'Rejeitada'],
  ] as const)('deve exibir o texto em pt-BR quando o status é %s', (status, label) => {
    render(<IdeaStatusBadge status={status} />)

    expect(screen.getByText(label)).toBeInTheDocument()
  })
})
