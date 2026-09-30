import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { loginUsersFixture } from '../../test/fixtures'
import { LoginForm } from './LoginForm'

describe('LoginForm', () => {
  it('deve agrupar administradores e colaboradores com o departamento quando lista os usuários', () => {
    render(<LoginForm users={loginUsersFixture} onSubmit={vi.fn()} />)

    const admins = screen.getByRole('group', { name: 'Administradores' })
    const collaborators = screen.getByRole('group', { name: 'Colaboradores' })
    expect(within(admins).getByRole('option', { name: 'Administrador do Programa — Operações (admin)' })).toBeInTheDocument()
    expect(within(collaborators).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Ana Teixeira — Comercial',
      'Rafael Castro — Recursos Humanos',
    ])
  })

  it('deve desabilitar "Entrar" quando nenhum usuário foi selecionado', () => {
    render(<LoginForm users={loginUsersFixture} onSubmit={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()
  })

  it('deve enviar o id do usuário quando o usuário seleciona e clica em "Entrar"', async () => {
    const onSubmit = vi.fn()
    render(<LoginForm users={loginUsersFixture} onSubmit={onSubmit} />)

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Usuário' }), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(onSubmit).toHaveBeenCalledWith(5)
  })

  it('deve mostrar "Entrando…" e bloquear o formulário quando está enviando', () => {
    render(<LoginForm users={loginUsersFixture} onSubmit={vi.fn()} isSubmitting />)

    expect(screen.getByRole('button', { name: 'Entrando…' })).toBeDisabled()
    expect(screen.getByRole('combobox', { name: 'Usuário' })).toBeDisabled()
  })

  it('deve exibir o erro como alerta quando recebe errorMessage', () => {
    render(<LoginForm users={loginUsersFixture} onSubmit={vi.fn()} errorMessage="Usuário não encontrado." />)

    expect(screen.getByRole('alert')).toHaveTextContent('Usuário não encontrado.')
  })

  it('deve omitir o grupo de administradores quando não há admins na lista', () => {
    render(<LoginForm users={loginUsersFixture.filter((user) => user.role === 'USER')} onSubmit={vi.fn()} />)

    expect(screen.queryByRole('group', { name: 'Administradores' })).not.toBeInTheDocument()
  })
})
