import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded'
import { Link } from 'react-router-dom'
import { formatPointsLabel } from '../../lib/format'
import type { AdminUser } from '../../services/adminApi'
import { Icon } from '../ui/Icon'
import { rt } from '../ui/responsiveTable'
import { linkClass } from '../ui/styles'

interface UserListProps {
  users: AdminUser[]
  /** Estado repassado ao link do extrato (ex.: busca atual, para o "Voltar"). */
  linkState?: unknown
}

/** Lista de usuários da área admin: tabela em `md+`, cartões no mobile. */
export function UserList({ users, linkState }: UserListProps) {
  return (
    <div className={rt.wrapper}>
      <table className={rt.table}>
        <caption className="sr-only">Usuários</caption>
        <thead className={rt.thead}>
          <tr>
            <th scope="col" className={rt.th}>
              Colaborador
            </th>
            <th scope="col" className={rt.th}>
              Departamento
            </th>
            <th scope="col" className={rt.th}>
              Papel
            </th>
            <th scope="col" className={`${rt.th} md:text-right`}>
              Pontos (total)
            </th>
            <th scope="col" className={rt.th}>
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody className={rt.tbody}>
          {users.map((user) => (
            <tr key={user.id} className={rt.tr}>
              <th scope="row" className={`${rt.td} font-normal`}>
                <span className="block font-semibold text-ink">{user.name}</span>
                <span className="block text-xs break-all text-ink-muted">{user.email}</span>
              </th>
              <td className={rt.td}>
                <span className={rt.cellLabel}>Departamento: </span>
                {user.department}
              </td>
              <td className={rt.td}>
                <span className={rt.cellLabel}>Papel: </span>
                {user.role === 'ADMIN' ? (
                  <span className="rounded-full border border-primary bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary-dark">
                    Administrador
                  </span>
                ) : (
                  'Colaborador'
                )}
              </td>
              <td className={`${rt.td} font-semibold text-ink md:text-right`}>
                <span className={rt.cellLabel}>Pontos: </span>
                {formatPointsLabel(user.totalPoints)}
              </td>
              <td className={`${rt.td} pt-2 md:pt-3`}>
                <Link
                  to={`/admin/usuarios/${user.id}`}
                  state={linkState}
                  className={`${linkClass} inline-flex min-h-11 items-center gap-1.5`}
                  aria-label={`Ver extrato de ${user.name}`}
                >
                  <Icon icon={ReceiptLongRounded} className="text-lg" />
                  Ver extrato
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
