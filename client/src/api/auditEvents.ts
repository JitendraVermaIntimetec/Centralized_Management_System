import axios from 'axios'
import { apiClient } from './client'

export type AuditActor = {
  id: string
  type: 'USER' | 'SERVICE' | 'SYSTEM'
}

export type AuditEntity = {
  type: string
  id: string
}

export type AuditContext = {
  requestId?: string
  sourceIp?: string
  userAgent?: string
}

export type AuditEvent = {
  id: string
  eventId: string
  applicationId: string
  applicationName: string
  appCode: string
  environmentId: string
  environmentName: string
  actor: AuditActor
  action: string
  category: string
  entity: AuditEntity
  summary: string
  changes: Record<string, unknown>
  context: AuditContext
  eventTime: string
  receivedAt: string
}

export type AuditCategory =
  | 'AUTHENTICATION'
  | 'CONFIGURATION'
  | 'USER_MANAGEMENT'
  | 'DATA_CHANGE'
  | 'ACCESS'

export const auditCategoryOptions: { value: AuditCategory; label: string }[] = [
  { value: 'AUTHENTICATION', label: 'Authentication' },
  { value: 'CONFIGURATION', label: 'Configuration' },
  { value: 'USER_MANAGEMENT', label: 'User management' },
  { value: 'DATA_CHANGE', label: 'Data change' },
  { value: 'ACCESS', label: 'Access' },
]

export type AuditSearchQuery = {
  applicationId?: string
  environmentId?: string
  actorId?: string
  action?: string
  category?: AuditCategory
  entityType?: string
  entityId?: string
  correlationId?: string
  from?: string
  to?: string
  page?: number
  pageSize?: number
}

export type AuditRejection = {
  id: string
  applicationId: string
  applicationName: string
  appCode: string
  eventId: string
  reason: string
  receivedAt: string
}

export type AuditRejectionQuery = {
  applicationId?: string
  page?: number
  pageSize?: number
}

export type AuditRejectionSearchResult = {
  rejections: AuditRejection[]
  page: number
  pageSize: number
  total: number
}

export type AuditSearchResult = {
  events: AuditEvent[]
  page: number
  pageSize: number
  total: number
}

export function localAuditDayBound(
  date: string,
  bound: 'start' | 'end',
): string {
  const [year, month, day] = date.split('-').map(Number)
  const localDate =
    bound === 'start'
      ? new Date(year, month - 1, day, 0, 0, 0, 0)
      : new Date(year, month - 1, day, 23, 59, 59, 999)
  return localDate.toISOString()
}

export class AuditEventsApi {
  async search(query: AuditSearchQuery): Promise<AuditSearchResult> {
    const response = await apiClient.get<AuditSearchResult>('/api/v1/audit-events', {
      params: query,
    })
    return response.data
  }

  async fetchEvent(auditEventId: string): Promise<AuditEvent> {
    const response = await apiClient.get<{ event: AuditEvent }>(
      `/api/v1/audit-events/${auditEventId}`,
    )
    return response.data.event
  }

  async searchRejections(
    query: AuditRejectionQuery,
  ): Promise<AuditRejectionSearchResult> {
    const response = await apiClient.get<AuditRejectionSearchResult>(
      '/api/v1/audit-events/rejections',
      { params: query },
    )
    return response.data
  }

  async exportEvents(query: AuditSearchQuery): Promise<Blob> {
    try {
      const response = await apiClient.get<Blob>('/api/v1/audit-events/export', {
        params: query,
        responseType: 'blob',
      })
      return response.data
    } catch (error) {
      await this.replaceBlobErrorBody(error)
      throw error
    }
  }

  private async replaceBlobErrorBody(error: unknown): Promise<void> {
    if (!axios.isAxiosError(error) || !(error.response?.data instanceof Blob)) {
      return
    }

    const text = await error.response.data.text()
    try {
      error.response.data = JSON.parse(text) as unknown
    } catch {
      error.response.data = { error: { message: text } }
    }
  }
}

export const auditEventsApi = new AuditEventsApi()

export function searchAuditEvents(
  query: AuditSearchQuery,
): Promise<AuditSearchResult> {
  return auditEventsApi.search(query)
}

export function fetchAuditEvent(auditEventId: string): Promise<AuditEvent> {
  return auditEventsApi.fetchEvent(auditEventId)
}

export function exportAuditEvents(query: AuditSearchQuery): Promise<Blob> {
  return auditEventsApi.exportEvents(query)
}

export function searchAuditRejections(
  query: AuditRejectionQuery,
): Promise<AuditRejectionSearchResult> {
  return auditEventsApi.searchRejections(query)
}
