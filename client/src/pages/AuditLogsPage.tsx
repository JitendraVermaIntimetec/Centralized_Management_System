import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  fetchApplications,
  fetchEnvironments,
  type ApplicationEnvironment,
  type RegisteredApplication,
} from '../api/applications'
import {
  exportAuditEvents,
  searchAuditEvents,
  type AuditEvent,
  type AuditSearchQuery,
} from '../api/auditEvents'
import { readApiError } from '../api/client'
import { useAuth } from '../auth/useAuth'

const pageSize = 25

export function AuditLogsPage() {
  const { user } = useAuth()
  const [applications, setApplications] = useState<RegisteredApplication[]>([])
  const [environments, setEnvironments] = useState<ApplicationEnvironment[]>([])
  const [applicationId, setApplicationId] = useState('')
  const [environmentId, setEnvironmentId] = useState('')
  const [actorId, setActorId] = useState('')
  const [action, setAction] = useState('')
  const [entityType, setEntityType] = useState('')
  const [entityId, setEntityId] = useState('')
  const [correlationId, setCorrelationId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [events, setEvents] = useState<AuditEvent[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [searchError, setSearchError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSearching, setIsSearching] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  const isSuperAdmin = user?.role === 'super_admin'
  const pageCount = Math.max(1, Math.ceil(total / pageSize))

  useEffect(() => {
    let ignore = false

    fetchApplications()
      .then((loadedApplications) => {
        if (!ignore) {
          setApplications(loadedApplications)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load applications.'))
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
  }, [])

  useEffect(() => {
    if (!applicationId) {
      return
    }

    let ignore = false

    fetchEnvironments(applicationId)
      .then((loadedEnvironments) => {
        if (!ignore) {
          setEnvironments(loadedEnvironments)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load environments.'))
        }
      })

    return () => {
      ignore = true
    }
  }, [applicationId])

  function changeApplication(nextApplicationId: string) {
    setApplicationId(nextApplicationId)
    setEnvironmentId('')
    setEnvironments([])
    setEvents([])
    setTotal(0)
    setPage(1)
    setHasSearched(false)
    setSearchError('')
  }

  function currentQuery(nextPage: number): AuditSearchQuery {
    return {
      ...(applicationId ? { applicationId } : {}),
      ...(environmentId ? { environmentId } : {}),
      ...(actorId.trim() ? { actorId: actorId.trim() } : {}),
      ...(action.trim() ? { action: action.trim() } : {}),
      ...(entityType.trim() ? { entityType: entityType.trim() } : {}),
      ...(entityId.trim() ? { entityId: entityId.trim() } : {}),
      ...(correlationId.trim() ? { correlationId: correlationId.trim() } : {}),
      ...(fromDate ? { from: fromDate } : {}),
      ...(toDate ? { to: toDate } : {}),
      page: nextPage,
      pageSize,
    }
  }

  async function loadPage(nextPage: number) {
    if (!isSuperAdmin && !applicationId) {
      setSearchError('Select an application to search audit events.')
      return
    }

    setIsSearching(true)
    setSearchError('')
    try {
      const result = await searchAuditEvents(currentQuery(nextPage))
      setEvents(result.events)
      setTotal(result.total)
      setPage(result.page)
      setHasSearched(true)
    } catch (error) {
      setSearchError(readApiError(error, 'Unable to search audit events.'))
    } finally {
      setIsSearching(false)
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await loadPage(1)
  }

  async function handleExport() {
    if (!applicationId) {
      setSearchError('Select an application to export audit events.')
      return
    }

    setIsExporting(true)
    setSearchError('')
    try {
      const file = await exportAuditEvents(currentQuery(1))
      const downloadUrl = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = downloadUrl
      link.download = 'audit-events.csv'
      link.click()
      URL.revokeObjectURL(downloadUrl)
    } catch (error) {
      setSearchError(readApiError(error, 'Unable to export audit events.'))
    } finally {
      setIsExporting(false)
    }
  }

  if (isLoading) {
    return (
      <section className="page">
        <p className="lede">Loading audit investigation...</p>
      </section>
    )
  }

  return (
    <section className="audit-page">
      <header className="audit-header">
        <div className="page-header">
          <p className="eyebrow">Audit investigation</p>
          <h1>Audit logs</h1>
          <p className="lede">
            Search activity events by application, actor, action, entity, date,
            and correlation id. Open an event to inspect its change details.
          </p>
        </div>

        <form className="audit-toolbar" onSubmit={handleSearch}>
          <label>
            Application
            <select
              name="applicationId"
              value={applicationId}
              onChange={(event) => changeApplication(event.target.value)}
              required={!isSuperAdmin}
            >
              <option value="">
                {isSuperAdmin ? 'All applications' : 'Select an application'}
              </option>
              {applications.map((application) => (
                <option key={application.id} value={application.id}>
                  {application.name} ({application.appCode})
                </option>
              ))}
            </select>
          </label>
          <label>
            Environment
            <select
              name="environmentId"
              value={environmentId}
              onChange={(event) => setEnvironmentId(event.target.value)}
              disabled={!applicationId}
            >
              <option value="">All environments</option>
              {environments.map((environment) => (
                <option key={environment.id} value={environment.id}>
                  {environment.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Actor
            <input
              name="actorId"
              value={actorId}
              onChange={(event) => setActorId(event.target.value)}
              placeholder="Actor id"
            />
          </label>
          <label>
            Action
            <input
              name="action"
              value={action}
              onChange={(event) => setAction(event.target.value)}
              placeholder="UPDATE"
            />
          </label>
          <label>
            Entity type
            <input
              name="entityType"
              value={entityType}
              onChange={(event) => setEntityType(event.target.value)}
              placeholder="CUSTOMER"
            />
          </label>
          <label>
            Entity id
            <input
              name="entityId"
              value={entityId}
              onChange={(event) => setEntityId(event.target.value)}
              placeholder="customer-501"
            />
          </label>
          <label>
            Correlation id
            <input
              name="correlationId"
              value={correlationId}
              onChange={(event) => setCorrelationId(event.target.value)}
              placeholder="Request id"
            />
          </label>
          <label>
            From
            <input
              type="date"
              name="fromDate"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </label>
          <label>
            To
            <input
              type="date"
              name="toDate"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
            />
          </label>
          <div className="audit-toolbar-actions">
            <button type="submit" disabled={isSearching}>
              {isSearching ? 'Searching...' : 'Search'}
            </button>
            <button
              type="button"
              className="audit-export"
              onClick={() => void handleExport()}
              disabled={isExporting}
            >
              {isExporting ? 'Exporting...' : 'Export CSV'}
            </button>
          </div>
        </form>
      </header>

      <section className="panel audit-results">
        {loadError ? <p className="form-error">{loadError}</p> : null}
        {searchError ? <p className="form-error">{searchError}</p> : null}

        <div className="audit-results-heading">
          <h2>Events</h2>
          {hasSearched ? (
            <p className="audit-count">
              {total} matching event{total === 1 ? '' : 's'}
            </p>
          ) : null}
        </div>

        {!hasSearched ? (
          <p className="lede">
            Choose filters and search to review the audit trail.
          </p>
        ) : null}
        {hasSearched && events.length === 0 ? (
          <p className="lede">No audit events match these filters.</p>
        ) : null}

        {events.length > 0 ? (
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
                onClick={() => void loadPage(page - 1)}
                disabled={page <= 1 || isSearching}
              >
                Previous
              </button>
              <p>
                Page {page} of {pageCount}
              </p>
              <button
                type="button"
                onClick={() => void loadPage(page + 1)}
                disabled={page >= pageCount || isSearching}
              >
                Next
              </button>
            </div>
          </>
        ) : null}
      </section>
    </section>
  )
}
