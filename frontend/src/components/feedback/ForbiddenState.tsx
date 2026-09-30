import { Link } from 'react-router-dom'
import { buttonPrimary } from '../ui/styles'

interface ForbiddenStateProps {
  title?: string
  message: string
}

/** Tela amigável de acesso negado (403) com caminho de volta. */
export function ForbiddenState({ title = 'Acesso não permitido', message }: ForbiddenStateProps) {
  return (
    <section aria-labelledby="forbidden-title" className="space-y-3 py-10 text-center">
      <p className="text-sm font-semibold text-ink-muted">Erro 403</p>
      <h1 id="forbidden-title" className="text-2xl font-bold text-ink">
        {title}
      </h1>
      <p className="mx-auto max-w-md text-ink-muted">{message}</p>
      <Link to="/" className={buttonPrimary}>
        Voltar ao ranking
      </Link>
    </section>
  )
}
