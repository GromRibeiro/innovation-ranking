import { useId, useState, type FormEvent } from 'react'
import type { LoginUserOption } from '../../services/authApi'
import { buttonPrimary, inputClass, labelClass } from '../ui/styles'

interface LoginFormProps {
  users: LoginUserOption[]
  onSubmit: (userId: number) => void
  isSubmitting?: boolean
  /** Mensagem de erro do último envio (ex.: usuário não encontrado). */
  errorMessage?: string | null
}

/**
 * Formulário do login MOCK: escolhe um usuário (sem senha). Os usuários são
 * agrupados em administradores e colaboradores, com o departamento visível.
 */
export function LoginForm({ users, onSubmit, isSubmitting = false, errorMessage }: LoginFormProps) {
  const selectId = useId()
  const errorId = useId()
  const [selected, setSelected] = useState('')
  const admins = users.filter((user) => user.role === 'ADMIN')
  const collaborators = users.filter((user) => user.role !== 'ADMIN')

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (selected) onSubmit(Number(selected))
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div>
        <label htmlFor={selectId} className={labelClass}>
          Usuário
        </label>
        <select
          id={selectId}
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
          disabled={isSubmitting}
          required
          aria-describedby={errorMessage ? errorId : undefined}
          className={`${inputClass} mt-1`}
        >
          <option value="">Selecione um usuário…</option>
          {admins.length > 0 && (
            <optgroup label="Administradores">
              {admins.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} — {user.department} (admin)
                </option>
              ))}
            </optgroup>
          )}
          {collaborators.length > 0 && (
            <optgroup label="Colaboradores">
              {collaborators.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} — {user.department}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>

      {errorMessage && (
        <p id={errorId} role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorMessage}
        </p>
      )}

      <button type="submit" className={`${buttonPrimary} w-full sm:w-auto`} disabled={!selected || isSubmitting}>
        {isSubmitting ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  )
}
