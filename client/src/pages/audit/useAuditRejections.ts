import { useEffect, useState } from 'react'
import {
  fetchApplications,
  type RegisteredApplication,
} from '../../api/applications'
import {
  searchAuditRejections,
  type AuditRejection,
} from '../../api/auditEvents'
import { readApiError } from '../../api/client'

const rejectionPageSize = 25

export function useAuditRejections() {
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

  return {
    applications,
    applicationId,
    rejections,
    page,
    pageCount,
    total,
    loadError,
    isLoading,
    changeApplication,
    changePage,
  }
}
