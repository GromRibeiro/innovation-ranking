import { Menu, MenuButton, MenuHeading, MenuItem, MenuItems, MenuSection } from '@headlessui/react'
import AccountCircleRounded from '@mui/icons-material/AccountCircleRounded'
import AdminPanelSettingsRounded from '@mui/icons-material/AdminPanelSettingsRounded'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import LeaderboardRounded from '@mui/icons-material/LeaderboardRounded'
import LightbulbRounded from '@mui/icons-material/LightbulbRounded'
import LoginRounded from '@mui/icons-material/LoginRounded'
import LogoutRounded from '@mui/icons-material/LogoutRounded'
import type { SvgIconComponent } from '@mui/icons-material'
import type { ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { Icon } from '../ui/Icon'

interface LayoutProps {
  children: ReactNode
}

const headerFocus =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-surface ${headerFocus} ${
    isActive ? 'bg-primary-dark' : 'hover:bg-primary-dark'
  }`

const headerButtonClass = `inline-flex min-h-11 items-center gap-1.5 rounded-md border border-surface px-3 text-sm font-semibold text-surface hover:bg-primary-dark ${headerFocus}`

interface NavItem {
  to: string
  label: string
  icon: SvgIconComponent
  end?: boolean
}

/**
 * Estrutura base: header azul com navegação por papel (Ranking para todos,
 * "Minhas ideias" para colaboradores, "Admin" para administradores) e menu do
 * usuário (Headless UI `Menu`: nome, papel e "Sair"). No mobile o botão mostra
 * só o avatar (nome e papel ficam no menu e no `aria-label`), mantendo título e
 * conta na mesma linha em 375px; a navegação ocupa uma linha própria no mobile
 * e vai para o meio do header a partir de `md`.
 */
export function Layout({ children }: LayoutProps) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const items: NavItem[] = [{ to: '/', label: 'Ranking', icon: LeaderboardRounded, end: true }]
  if (user?.role === 'USER') items.push({ to: '/minhas-ideias', label: 'Minhas ideias', icon: LightbulbRounded })
  if (user?.role === 'ADMIN') items.push({ to: '/admin', label: 'Admin', icon: AdminPanelSettingsRounded })

  const handleSignOut = () => {
    signOut()
    navigate('/')
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="border-b-4 border-primary-dark bg-primary">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link
            to="/"
            className={`order-1 rounded-md text-lg font-bold text-surface sm:text-xl ${headerFocus}`}
          >
            Ranking de Inovação
          </Link>

          <div className="order-2 ml-auto flex min-w-0 items-center md:order-3 md:ml-0">
            {user ? (
              <UserMenu
                name={user.name}
                roleLabel={user.role === 'ADMIN' ? 'Administrador' : 'Colaborador'}
                onSignOut={handleSignOut}
              />
            ) : (
              <NavLink to="/login" className={headerButtonClass}>
                <Icon icon={LoginRounded} className="text-lg" />
                Entrar
              </NavLink>
            )}
          </div>

          <nav aria-label="Navegação principal" className="order-3 w-full md:order-2 md:ml-auto md:w-auto">
            <ul className="flex flex-wrap gap-1">
              {items.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} className={navLinkClass}>
                    <Icon icon={item.icon} className="text-lg" />
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      <footer className="border-t border-line">
        <p className="mx-auto max-w-5xl px-4 py-4 text-xs text-ink-muted sm:px-6">
          Pontuação por contribuições de inovação: ideia enviada, aprovada para avaliação e
          implementada.
        </p>
      </footer>
    </div>
  )
}

interface UserMenuProps {
  name: string
  roleLabel: string
  onSignOut: () => void
}

/** Botão com nome/papel que abre o menu da conta (setas, Esc e clique fora do Headless UI). */
function UserMenu({ name, roleLabel, onSignOut }: UserMenuProps) {
  return (
    <Menu>
      <MenuButton
        aria-label={`Menu da conta: ${name}, ${roleLabel}`}
        className={`inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-md px-2 text-surface hover:bg-primary-dark data-open:bg-primary-dark ${headerFocus}`}
      >
        <Icon icon={AccountCircleRounded} className="text-2xl" />
        <span aria-hidden="true" className="hidden min-w-0 text-left text-sm leading-tight sm:block">
          <span className="block max-w-56 truncate font-semibold">{name}</span>
          <span className="block text-xs">{roleLabel}</span>
        </span>
        <Icon icon={ExpandMoreRounded} className="text-xl" />
      </MenuButton>
      <MenuItems
        anchor="bottom end"
        transition
        className="z-30 w-56 rounded-lg border border-line bg-surface p-1 text-ink shadow-lg [--anchor-gap:0.5rem] focus:outline-none transition duration-150 ease-out data-closed:scale-95 data-closed:opacity-0 motion-reduce:transition-none"
      >
        <MenuSection>
          <MenuHeading className="px-3 py-2 text-sm">
            <span className="block truncate font-semibold">{name}</span>
            <span className="block text-xs text-ink-muted">{roleLabel}</span>
          </MenuHeading>
        </MenuSection>
        <div className="my-1 border-t border-line" aria-hidden="true" />
        <MenuItem>
          <button
            type="button"
            onClick={onSignOut}
            className="flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-semibold data-focus:bg-primary-soft"
          >
            <Icon icon={LogoutRounded} className="text-lg text-ink-muted" />
            Sair
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  )
}
