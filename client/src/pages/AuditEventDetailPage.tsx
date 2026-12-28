import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchAuditEvent, type AuditEvent } from '../api/auditEvents'
import { readApiError } from '../api/client'

export function AuditEventDetailPage() {
  const { auditEventId = '' } = useParams()
  const [event, setEvent] = useState<AuditEvent | null>(null)
  const [loadError, setLoadError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let ignore = false

    fetchAuditEvent(auditEventId)
      .then((loadedEvent) => {
        if (!ignore) {
          setEvent(loadedEvent)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load the audit event.'))
        }
      })
      .finally(() => {
        if (!ignore) {
          setIsLoading(false)
        }
      })

    return () => {
      ignore = true
    }
  }, [auditEventId])

  if (isLoading) {
    return (
      <section className="page">
        <p className="lede">Loading audit event...</p>
      </section>
    )
  }

  if (!event) {
    return (
      <section className="page page-wide">
        <p className="form-error">{loadError || 'Audit event was not found.'}</p>
        <p>
          <Link to="/audit">Back to audit logs</Link>
        </p>
      </section>
    )
  }

  const changeEntries = Object.entries(event.changes)

  return (
    <section className="audit-page">
      <header className="page-header">
        <p className="eyebrow">Audit investigation</p>
        <h1>{event.action} on {event.entity.type}</h1>
        <p className="lede">{event.summary || 'No summary was recorded.'}</p>
        <p>
          <Link to="/audit">Back to audit logs</Link>
        </p>
      </header>

      <section className="panel">
        <h2>Event details</h2>
        <dl className="audit-detail-grid">
          <div>
            <dt>Event id</dt>
            <dd>{event.eventId}</dd>
          </div>
          <div>
            <dt>Application</dt>
            <dd>
              {event.applicationName} ({event.appCode})
            </dd>
          </div>
          <div>
            <dt>Environment</dt>
            <dd>{event.environmentName || '—'}</dd>
          </div>
          <div>
            <dt>Category</dt>
            <dd>{event.category || '—'}</dd>
          </div>
          <div>
            <dt>Actor</dt>
            <dd>
              {event.actor.id} · {event.actor.type}
            </dd>
          </div>
          <div>
            <dt>Entity</dt>
            <dd>
              {event.entity.type} · {event.entity.id}
            </dd>
          </div>
          <div>
            <dt>Event time</dt>
            <dd>{new Date(event.eventTime).toLocaleString()}</dd>
          </div>
          <div>
            <dt>Received at</dt>
            <dd>{new Date(event.receivedAt).toLocaleString()}</dd>
          </div>
          <div>
            <dt>Correlation id</dt>
            <dd>{event.context.requestId || '—'}</dd>
          </div>
          <div>
            <dt>Source IP</dt>
            <dd>{event.context.sourceIp || '—'}</dd>
          </div>
        </dl>
      </section>

      <section className="panel">
        <h2>Changes</h2>
        {changeEntries.length === 0 ? (
          <p className="lede">No before and after values were recorded.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Before</th>
                  <th>After</th>
                </tr>
              </thead>
              <tbody>
                {changeEntries.map(([field, value]) => (
                  <tr key={field}>
                    <td>{field}</td>
                    <td>{formatChangeValue(value, 'before')}</td>
                    <td>{formatChangeValue(value, 'after')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}

function formatChangeValue(value: unknown, side: 'before' | 'after'): string {
  if (typeof value === 'object' && value !== null && side in value) {
    return formatUnknown((value as Record<string, unknown>)[side])
  }

  return side === 'after' ? formatUnknown(value) : '—'
}

function formatUnknown(value: unknown): string {
  if (value === undefined || value === null) {
    return '—'
  }
  if (typeof value === 'string') {
    return value
  }
  return JSON.stringify(value)
}
