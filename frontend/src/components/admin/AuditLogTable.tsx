import { describeAuditPayload, describeAuditTarget } from '../../lib/audit'
import { formatDateTime } from '../../lib/format'
import { AUDIT_ACTION_LABELS } from '../../lib/labels'
import type { AuditLog } from '../../services/adminApi'
import { rt } from '../ui/responsiveTable'

interface AuditLogTableProps {
  logs: AuditLog[]
}

/** Trilha de auditoria: tabela em `md+`, cartões abaixo disso. */
export function AuditLogTable({ logs }: AuditLogTableProps) {
  return (
    <div className={rt.wrapper}>
      <table className={rt.table}>
        <caption className="sr-only">Registros de auditoria</caption>
        <thead className={rt.thead}>
          <tr>
            <th scope="col" className={rt.th}>
              Data/hora
            </th>
            <th scope="col" className={rt.th}>
              Ator
            </th>
            <th scope="col" className={rt.th}>
              Ação
            </th>
            <th scope="col" className={rt.th}>
              Alvo
            </th>
            <th scope="col" className={rt.th}>
              Justificativa
            </th>
            <th scope="col" className={rt.th}>
              Detalhes
            </th>
          </tr>
        </thead>
        <tbody className={rt.tbody}>
          {logs.map((log) => (
            <tr key={log.id} className={rt.tr}>
              <td className={`${rt.td} text-ink-muted md:whitespace-nowrap`}>
                <span className={rt.cellLabel}>Data/hora: </span>
                {formatDateTime(log.createdAt)}
              </td>
              <td className={rt.td}>
                <span className={rt.cellLabel}>Ator: </span>
                {log.actor.name}
              </td>
              <th scope="row" className={`${rt.td} font-semibold text-ink`}>
                <span className={`${rt.cellLabel} font-medium`}>Ação: </span>
                {AUDIT_ACTION_LABELS[log.action] ?? log.action}
              </th>
              <td className={rt.td}>
                <span className={rt.cellLabel}>Alvo: </span>
                {describeAuditTarget(log)}
              </td>
              <td className={`${rt.td} text-ink`}>
                <span className={rt.cellLabel}>Justificativa: </span>
                {log.justification}
              </td>
              <td className={`${rt.td} text-ink-muted`}>
                <span className={rt.cellLabel}>Detalhes: </span>
                {describeAuditPayload(log)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
