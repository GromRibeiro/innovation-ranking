import UndoRounded from '@mui/icons-material/UndoRounded'
import { formatDateTime, formatSignedPoints } from '../../lib/format'
import { EVENT_TYPE_LABELS } from '../../lib/labels'
import { canRevertEvent, type HistoryEvent } from '../../services/usersApi'
import { Icon } from '../ui/Icon'
import { rt } from '../ui/responsiveTable'
import { buttonSecondary } from '../ui/styles'

interface StatementEventsTableProps {
  events: HistoryEvent[]
  onRevert: (event: HistoryEvent) => void
}

function eventDescription(event: HistoryEvent): string {
  return `${EVENT_TYPE_LABELS[event.eventType]} #${event.id}`
}

/**
 * Eventos do extrato (ledger). O botão "Estornar" só fica habilitado para
 * eventos originais ainda não estornados; estornos e eventos já estornados
 * ficam marcados e com o botão desabilitado.
 */
export function StatementEventsTable({ events, onRevert }: StatementEventsTableProps) {
  return (
    <div className={rt.wrapper}>
      <table className={rt.table}>
        <caption className="sr-only">Eventos de pontuação</caption>
        <thead className={rt.thead}>
          <tr>
            <th scope="col" className={rt.th}>
              Data
            </th>
            <th scope="col" className={rt.th}>
              Evento
            </th>
            <th scope="col" className={rt.th}>
              Ideia / justificativa
            </th>
            <th scope="col" className={`${rt.th} md:text-right`}>
              Pontos
            </th>
            <th scope="col" className={rt.th}>
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody className={rt.tbody}>
          {events.map((event) => {
            const revertible = canRevertEvent(event)
            return (
              <tr key={event.id} className={rt.tr}>
                <td className={`${rt.td} text-ink-muted md:whitespace-nowrap`}>
                  <span className={rt.cellLabel}>Data: </span>
                  {formatDateTime(event.occurredAt)}
                </td>
                <th scope="row" className={`${rt.td} font-normal`}>
                  <span className="font-semibold text-ink">{EVENT_TYPE_LABELS[event.eventType]}</span>{' '}
                  <span className="text-xs text-ink-muted">#{event.id}</span>
                  {event.reversedByEventId !== null && (
                    <span className="mt-1 block w-fit rounded-full border border-danger bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
                      Estornado pelo #{event.reversedByEventId}
                    </span>
                  )}
                  {event.eventType === 'REVERSAL' && event.reversedEventId !== null && (
                    <span className="mt-1 block text-xs text-ink-muted">
                      Estorno do evento #{event.reversedEventId}
                    </span>
                  )}
                </th>
                <td className={rt.td}>
                  {event.ideaTitle && (
                    <span className="block text-ink">
                      <span className={rt.cellLabel}>Ideia: </span>
                      {event.ideaTitle}
                    </span>
                  )}
                  {event.justification && (
                    <span className="block text-ink-muted">
                      <span className={rt.cellLabel}>Justificativa: </span>
                      <q>{event.justification}</q>
                    </span>
                  )}
                  {!event.ideaTitle && !event.justification && <span className="text-ink-muted">—</span>}
                </td>
                <td className={`${rt.td} font-semibold md:text-right md:whitespace-nowrap`}>
                  <span className={rt.cellLabel}>Pontos: </span>
                  <span className={event.points < 0 ? 'text-danger' : 'text-ink'}>
                    {formatSignedPoints(event.points)}
                  </span>
                </td>
                <td className={`${rt.td} pt-2 md:pt-3`}>
                  <button
                    type="button"
                    className={`${buttonSecondary} w-full md:w-auto`}
                    onClick={() => onRevert(event)}
                    disabled={!revertible}
                    aria-label={`Estornar ${eventDescription(event)}`}
                    title={
                      revertible
                        ? undefined
                        : event.eventType === 'REVERSAL'
                          ? 'Estornos não podem ser estornados'
                          : 'Evento já estornado'
                    }
                  >
                    <Icon icon={UndoRounded} className="text-lg" />
                    Estornar
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
