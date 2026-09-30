import { NavLink, Outlet } from 'react-router-dom'

const SECTIONS = [
  { to: '/admin/usuarios', label: 'Usuários' },
  { to: '/admin/regras', label: 'Regras de pontuação' },
  { to: '/admin/auditoria', label: 'Auditoria' },
]

const sectionLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center justify-center rounded-md px-2 text-center text-sm font-semibold leading-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-4 ${
    isActive ? 'bg-primary text-surface' : 'text-ink hover:bg-primary-soft'
  }`

/** Moldura da área admin: título + navegação por sub-rotas (links, não abas). */
export function AdminLayout() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">Administração</h1>
        <p className="mt-1 text-ink-muted">
          Controle da pontuação. Toda alteração exige justificativa e fica registrada na auditoria.
        </p>
      </div>
      <nav aria-label="Seções da administração">
        <ul className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-surface-muted p-1 sm:inline-grid">
          {SECTIONS.map((section) => (
            <li key={section.to}>
              <NavLink to={section.to} className={sectionLinkClass}>
                {section.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Outlet />
    </div>
  )
}
