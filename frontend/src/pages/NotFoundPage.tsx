import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <section className="space-y-3 py-10 text-center">
      <h1 className="text-2xl font-bold text-ink">Página não encontrada</h1>
      <p className="text-ink-muted">O endereço acessado não existe.</p>
      <Link
        to="/"
        className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-surface hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Voltar ao ranking
      </Link>
    </section>
  )
}
