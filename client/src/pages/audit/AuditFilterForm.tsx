import type { FormEvent } from 'react'
import type {
  ApplicationEnvironment,
  RegisteredApplication,
} from '../../api/applications'
import { auditCategoryOptions } from '../../api/auditEvents'
import type { AuditFilters } from './useAuditSearch'

export function AuditFilterForm({
  applications,
  environments,
  filters,
  isSuperAdmin,
  isSearching,
  isExporting,
  onApplicationChange,
  onFilterChange,
  onSearch,
  onExport,
}: {
  applications: RegisteredApplication[]
  environments: ApplicationEnvironment[]
  filters: AuditFilters
  isSuperAdmin: boolean
  isSearching: boolean
  isExporting: boolean
  onApplicationChange: (applicationId: string) => void
  onFilterChange: <Key extends keyof AuditFilters>(
    key: Key,
    value: AuditFilters[Key],
  ) => void
  onSearch: (event: FormEvent<HTMLFormElement>) => void
  onExport: () => void
}) {
  return (
    <form className="audit-toolbar" onSubmit={onSearch}>
      <label>
        Application
        <select
          name="applicationId"
          value={filters.applicationId}
          onChange={(event) => onApplicationChange(event.target.value)}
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
          value={filters.environmentId}
          onChange={(event) => onFilterChange('environmentId', event.target.value)}
          disabled={!filters.applicationId}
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
          value={filters.actorId}
          onChange={(event) => onFilterChange('actorId', event.target.value)}
          placeholder="Actor id"
        />
      </label>
      <label>
        Action
        <input
          name="action"
          value={filters.action}
          onChange={(event) => onFilterChange('action', event.target.value)}
          placeholder="UPDATE"
        />
      </label>
      <label>
        Category
        <select
          name="category"
          value={filters.category}
          onChange={(event) =>
            onFilterChange(
              'category',
              event.target.value as AuditFilters['category'],
            )
          }
        >
          <option value="">All categories</option>
          {auditCategoryOptions.map((category) => (
            <option key={category.value} value={category.value}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Entity type
        <input
          name="entityType"
          value={filters.entityType}
          onChange={(event) => onFilterChange('entityType', event.target.value)}
          placeholder="CUSTOMER"
        />
      </label>
      <label>
        Entity id
        <input
          name="entityId"
          value={filters.entityId}
          onChange={(event) => onFilterChange('entityId', event.target.value)}
          placeholder="customer-501"
        />
      </label>
      <label>
        Correlation id
        <input
          name="correlationId"
          value={filters.correlationId}
          onChange={(event) =>
            onFilterChange('correlationId', event.target.value)
          }
          placeholder="Request id"
        />
      </label>
      <label>
        From
        <input
          type="date"
          name="fromDate"
          value={filters.fromDate}
          onChange={(event) => onFilterChange('fromDate', event.target.value)}
        />
      </label>
      <label>
        To
        <input
          type="date"
          name="toDate"
          value={filters.toDate}
          onChange={(event) => onFilterChange('toDate', event.target.value)}
        />
      </label>
      <div className="audit-toolbar-actions">
        <button type="submit" disabled={isSearching}>
          {isSearching ? 'Searching...' : 'Search'}
        </button>
        <button
          type="button"
          className="audit-export"
          onClick={onExport}
          disabled={isExporting}
        >
          {isExporting ? 'Exporting...' : 'Export CSV'}
        </button>
      </div>
    </form>
  )
}
