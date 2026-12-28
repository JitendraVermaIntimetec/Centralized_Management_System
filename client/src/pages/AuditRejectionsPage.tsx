import { RequireSuperAdmin } from '../auth/RequireSuperAdmin'
import { AuditRejectionTable } from './audit/AuditRejectionTable'
import { useAuditRejections } from './audit/useAuditRejections'

export function AuditRejectionsPage() {
  return (
    <RequireSuperAdmin>
      <RejectedAuditEvents />
    </RequireSuperAdmin>
  )
}

function RejectedAuditEvents() {
  const rejections = useAuditRejections()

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
            value={rejections.applicationId}
            onChange={(event) => rejections.changeApplication(event.target.value)}
          >
            <option value="">All applications</option>
            {rejections.applications.map((application) => (
              <option key={application.id} value={application.id}>
                {application.name} ({application.appCode})
              </option>
            ))}
          </select>
        </label>
      </form>

      <section className="panel audit-results">
        {rejections.loadError ? (
          <p className="form-error">{rejections.loadError}</p>
        ) : null}
        {rejections.isLoading ? (
          <p className="lede">Loading rejected events...</p>
        ) : null}

        <div className="audit-results-heading">
          <h2>Rejections</h2>
          {!rejections.isLoading ? (
            <p className="audit-count">
              {rejections.total} rejected event{rejections.total === 1 ? '' : 's'}
            </p>
          ) : null}
        </div>

        {!rejections.isLoading && rejections.rejections.length === 0 ? (
          <p className="lede">No rejected events match these filters.</p>
        ) : null}

        {rejections.rejections.length > 0 ? (
          <AuditRejectionTable
            rejections={rejections.rejections}
            page={rejections.page}
            pageCount={rejections.pageCount}
            isLoading={rejections.isLoading}
            onPageChange={rejections.changePage}
          />
        ) : null}
      </section>
    </section>
  )
}
