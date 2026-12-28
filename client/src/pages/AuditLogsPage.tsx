import { useAuth } from '../auth/useAuth'
import { AuditEventTable } from './audit/AuditEventTable'
import { AuditFilterForm } from './audit/AuditFilterForm'
import { useAuditSearch } from './audit/useAuditSearch'

export function AuditLogsPage() {
  const { user } = useAuth()
  const isSuperAdmin = user?.role === 'super_admin'
  const auditSearch = useAuditSearch(isSuperAdmin)

  if (auditSearch.isLoading) {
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
            Search activity events by application, actor, action, category,
            entity, date, and correlation id. Open an event to inspect its
            change details.
          </p>
        </div>

        <AuditFilterForm
          applications={auditSearch.applications}
          environments={auditSearch.environments}
          filters={auditSearch.filters}
          isSuperAdmin={isSuperAdmin}
          isSearching={auditSearch.isSearching}
          isExporting={auditSearch.isExporting}
          onApplicationChange={auditSearch.changeApplication}
          onFilterChange={auditSearch.updateFilter}
          onSearch={(event) => void auditSearch.handleSearch(event)}
          onExport={() => void auditSearch.handleExport()}
        />
      </header>

      <section className="panel audit-results">
        {auditSearch.loadError ? (
          <p className="form-error">{auditSearch.loadError}</p>
        ) : null}
        {auditSearch.searchError ? (
          <p className="form-error">{auditSearch.searchError}</p>
        ) : null}

        <div className="audit-results-heading">
          <h2>Events</h2>
          {auditSearch.hasSearched ? (
            <p className="audit-count">
              {auditSearch.total} matching event{auditSearch.total === 1 ? '' : 's'}
            </p>
          ) : null}
        </div>

        {!auditSearch.hasSearched ? (
          <p className="lede">
            Choose filters and search to review the audit trail.
          </p>
        ) : null}
        {auditSearch.hasSearched && auditSearch.events.length === 0 ? (
          <p className="lede">No audit events match these filters.</p>
        ) : null}

        {auditSearch.events.length > 0 ? (
          <AuditEventTable
            events={auditSearch.events}
            page={auditSearch.page}
            pageCount={auditSearch.pageCount}
            isSearching={auditSearch.isSearching}
            onPageChange={(page) => void auditSearch.handlePageChange(page)}
          />
        ) : null}
      </section>
    </section>
  )
}
