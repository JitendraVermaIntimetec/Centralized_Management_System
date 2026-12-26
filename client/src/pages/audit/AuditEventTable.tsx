import { Link } from 'react-router-dom'
import type { AuditEvent } from '../../api/auditEvents'

export function AuditEventTable({
  events,
  page,
  pageCount,
  isSearching,
  onPageChange,
}: {
  events: AuditEvent[]
  page: number
  pageCount: number
  isSearching: boolean
  onPageChange: (page: number) => void
}) {
  return (
    <>
      <div className="table-wrap">
        <table className="audit-table">
          <thead>
            <tr>
              <th>Event time</th>
              <th>Application</th>
              <th>Environment</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Entity</th>
              <th>Summary</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id}>
                <td>{new Date(event.eventTime).toLocaleString()}</td>
                <td>
                  {event.applicationName}
                  <span className="audit-muted">{event.appCode}</span>
                </td>
                <td>{event.environmentName || '—'}</td>
                <td>
                  {event.actor.id}
                  <span className="audit-muted">{event.actor.type}</span>
                </td>
                <td>
                  <span className="audit-badge">{event.action}</span>
                </td>
                <td>
                  {event.entity.type}
                  <span className="audit-muted">{event.entity.id}</span>
                </td>
                <td>{event.summary || '—'}</td>
                <td>
                  <Link to={`/audit/${event.id}`}>Open</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="audit-pagination">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1 || isSearching}
        >
          Previous
        </button>
        <p>
          Page {page} of {pageCount}
        </p>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount || isSearching}
        >
          Next
        </button>
      </div>
    </>
  )
}
