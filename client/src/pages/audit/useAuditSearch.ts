import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  fetchApplications,
  fetchEnvironments,
  type ApplicationEnvironment,
  type RegisteredApplication,
} from '../../api/applications'
import {
  exportAuditEvents,
  localAuditDayBound,
  searchAuditEvents,
  type AuditCategory,
  type AuditEvent,
  type AuditSearchQuery,
} from '../../api/auditEvents'
import { readApiError } from '../../api/client'

export const auditPageSize = 25

export type AuditFilters = {
  applicationId: string
  environmentId: string
  actorId: string
  action: string
  category: AuditCategory | ''
  entityType: string
  entityId: string
  correlationId: string
  fromDate: string
  toDate: string
}

const emptyFilters: AuditFilters = {
  applicationId: '',
  environmentId: '',
  actorId: '',
  action: '',
  category: '',
  entityType: '',
  entityId: '',
  correlationId: '',
  fromDate: '',
  toDate: '',
}

export function useAuditSearch(isSuperAdmin: boolean) {
  const [applications, setApplications] = useState<RegisteredApplication[]>([])
  const [environments, setEnvironments] = useState<ApplicationEnvironment[]>([])
  const [filters, setFilters] = useState<AuditFilters>(emptyFilters)
  const [submittedFilters, setSubmittedFilters] = useState<AuditFilters | null>(
    null,
  )
  const [events, setEvents] = useState<AuditEvent[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [searchError, setSearchError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSearching, setIsSearching] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  const hasSearched = submittedFilters !== null
  const pageCount = Math.max(1, Math.ceil(total / auditPageSize))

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
    if (!filters.applicationId) {
      return
    }

    let ignore = false

    fetchEnvironments(filters.applicationId)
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
  }, [filters.applicationId])

  function updateFilter<Key extends keyof AuditFilters>(
    key: Key,
    value: AuditFilters[Key],
  ) {
    setFilters((current) => ({ ...current, [key]: value }))
  }

  function changeApplication(applicationId: string) {
    setFilters({
      ...emptyFilters,
      applicationId,
    })
    setEnvironments([])
    setSubmittedFilters(null)
    setEvents([])
    setTotal(0)
    setPage(1)
    setSearchError('')
  }

  async function loadPage(nextPage: number, nextFilters: AuditFilters) {
    if (!isSuperAdmin && !nextFilters.applicationId) {
      setSearchError('Select an application to search audit events.')
      return
    }

    setIsSearching(true)
    setSearchError('')
    try {
      const result = await searchAuditEvents(toSearchQuery(nextFilters, nextPage))
      setEvents(result.events)
      setTotal(result.total)
      setPage(result.page)
      setSubmittedFilters(nextFilters)
    } catch (error) {
      setSearchError(readApiError(error, 'Unable to search audit events.'))
    } finally {
      setIsSearching(false)
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await loadPage(1, filters)
  }

  async function handlePageChange(nextPage: number) {
    if (!submittedFilters) {
      return
    }
    await loadPage(nextPage, submittedFilters)
  }

  async function handleExport() {
    const exportFilters = submittedFilters ?? filters
    if (!exportFilters.applicationId) {
      setSearchError('Select an application to export audit events.')
      return
    }

    setIsExporting(true)
    setSearchError('')
    try {
      const file = await exportAuditEvents(toSearchQuery(exportFilters, 1))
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

  return {
    applications,
    environments,
    filters,
    events,
    page,
    pageCount,
    total,
    loadError,
    searchError,
    isLoading,
    isSearching,
    isExporting,
    hasSearched,
    updateFilter,
    changeApplication,
    handleSearch,
    handlePageChange,
    handleExport,
  }
}

function toSearchQuery(filters: AuditFilters, page: number): AuditSearchQuery {
  return {
    ...(filters.applicationId ? { applicationId: filters.applicationId } : {}),
    ...(filters.environmentId ? { environmentId: filters.environmentId } : {}),
    ...(filters.actorId.trim() ? { actorId: filters.actorId.trim() } : {}),
    ...(filters.action.trim() ? { action: filters.action.trim() } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.entityType.trim()
      ? { entityType: filters.entityType.trim() }
      : {}),
    ...(filters.entityId.trim() ? { entityId: filters.entityId.trim() } : {}),
    ...(filters.correlationId.trim()
      ? { correlationId: filters.correlationId.trim() }
      : {}),
    ...(filters.fromDate
      ? { from: localAuditDayBound(filters.fromDate, 'start') }
      : {}),
    ...(filters.toDate ? { to: localAuditDayBound(filters.toDate, 'end') } : {}),
    page,
    pageSize: auditPageSize,
  }
}
