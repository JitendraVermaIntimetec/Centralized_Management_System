import { useEffect, useState } from 'react'
import {
  fetchApplications,
  type RegisteredApplication,
} from '../api/applications'
import {
  searchAuditRejections,
  type AuditRejection,
} from '../api/auditEvents'
import { readApiError } from '../api/client'
import { RequireSuperAdmin } from '../auth/RequireSuperAdmin'

const rejectionPageSize = 25

export function AuditRejectionsPage() {
  return (
    <RequireSuperAdmin>
      <RejectedAuditEvents />
    </RequireSuperAdmin>
  )
}

function RejectedAuditEvents() {
  const [applications, setApplications] = useState<RegisteredApplication[]>([])
  const [applicationId, setApplicationId] = useState('')
  const [rejections, setRejections] = useState<AuditRejection[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const pageCount = Math.max(1, Math.ceil(total / rejectionPageSize))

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

    return () => {
      ignore = true
    }
  }, [])

  useEffect(() => {
    let ignore = false

    searchAuditRejections({
      ...(applicationId ? { applicationId } : {}),
      page,
      pageSize: rejectionPageSize,
    })
      .then((result) => {
        if (!ignore) {
          setRejections(result.rejections)
          setTotal(result.total)
          setPage(result.page)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load rejected events.'))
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
  }, [applicationId, page])

  function changeApplication(nextApplicationId: string) {
    setIsLoading(true)
    setLoadError('')
    setApplicationId(nextApplicationId)
    setPage(1)
  }

  function changePage(nextPage: number) {
    setIsLoading(true)
    setLoadError('')
    setPage(nextPage)
  }

  return (
    <section className="audit-page">
      <header className="page-header">
        <p className="eyebrow">Audit investigation</p>
        <h1>Rejected events</h1>
        <p className="lede">
          Review events that CMS refused to store, including the application
          and the rejection reason.
        </p>
      </header>

      <form className="audit-toolbar" onSubmit={(event) => event.preventDefault()}>
        <label>
          Application
          <select
            name="applicationId"
            value={applicationId}
            onChange={(event) => changeApplication(event.target.value)}
          >
            <option value="">All applications</option>
            {applications.map((application) => (
              <option key={application.id} value={application.id}>
                {application.name} ({application.appCode})
              </option>
            ))}
          </select>
        </label>
      </form>

      <section className="panel audit-results">
        {loadError ? <p className="form-error">{loadError}</p> : null}
        {isLoading ? <p className="lede">Loading rejected events...</p> : null}

        <div className="audit-results-heading">
          <h2>Rejections</h2>
          {!isLoading ? (
            <p className="audit-count">
              {total} rejected event{total === 1 ? '' : 's'}
            </p>
          ) : null}
        </div>

        {!isLoading && rejections.length === 0 ? (
          <p className="lede">No rejected events match these filters.</p>
        ) : null}

        {rejections.length > 0 ? (
          <>
            <div className="table-wrap">
              <table className="audit-table">
                <thead>
                  <tr>
                    <th>Received at</th>
                    <th>Application</th>
                    <th>Event id</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {rejections.map((rejection) => (
                    <tr key={rejection.id}>
                      <td>
                        {new Date(rejection.receivedAt).toLocaleString()}
                      </td>
                      <td>
                        {rejection.applicationName}
                        <span className="audit-muted">{rejection.appCode}</span>
                      </td>
                      <td>{rejection.eventId || '—'}</td>
                      <td>{rejection.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="audit-pagination">
              <button
                type="button"
                onClick={() => changePage(page - 1)}
                disabled={page <= 1 || isLoading}
              >
                Previous
              </button>
              <p>
                Page {page} of {pageCount}
              </p>
              <button
                type="button"
                onClick={() => changePage(page + 1)}
                disabled={page >= pageCount || isLoading}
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
