import { HttpError } from '../http/errors.js'
import { isObjectId } from '../http/objectId.js'
import { AuditEvent, type PublicAuditEvent } from '../models/auditEvent.js'
import { Application } from '../models/application.js'
import { Environment } from '../models/environment.js'
import type { PublicUser } from '../models/user.js'
import {
  listVisibleApplications,
  loadApplicationAccess,
} from './applicationAccess.js'
import { toPublicAuditEvent } from './auditPresentation.js'

const defaultPageSize = 25
const maxPageSize = 100
export const auditExportRowLimit = 1000

export type AuditSearchQuery = {
  applicationId?: string
  environmentId?: string
  actorId?: string
  action?: string
  entityType?: string
  entityId?: string
  correlationId?: string
  from?: string
  to?: string
  page?: number
  pageSize?: number
}

export type AuditSearchResult = {
  events: PublicAuditEvent[]
  page: number
  pageSize: number
  total: number
}

export async function searchAuditEventsForUser(
  user: PublicUser,
  query: AuditSearchQuery,
): Promise<AuditSearchResult> {
  const page = normalizePage(query.page)
  const pageSize = normalizePageSize(query.pageSize)
  const filter = await auditSearchFilter(user, query)
  const [events, total] = await Promise.all([
    AuditEvent.find(filter)
      .sort({ eventTime: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize),
    AuditEvent.countDocuments(filter),
  ])

  return {
    events: await presentAuditEvents(events),
    page,
    pageSize,
    total,
  }
}

export async function getAuditEventForUser(
  user: PublicUser,
  auditEventId: string,
): Promise<PublicAuditEvent> {
  if (!isObjectId(auditEventId)) {
    throw new HttpError(400, 'Enter a valid audit event id.')
  }

  const event = await AuditEvent.findById(auditEventId)
  if (!event) {
    throw new HttpError(404, 'Audit event was not found.')
  }

  await loadApplicationAccess(user, String(event.applicationId), 'read')
  const [presented] = await presentAuditEvents([event])
  if (!presented) {
    throw new HttpError(404, 'Audit event was not found.')
  }

  return presented
}

export async function exportAuditEventsForUser(
  user: PublicUser,
  query: AuditSearchQuery,
): Promise<string> {
  if (!query.applicationId) {
    throw new HttpError(400, 'Select an application to export audit events.')
  }

  await loadApplicationAccess(user, query.applicationId, 'read')
  const filter = await auditSearchFilter(user, query)
  const events = await AuditEvent.find(filter)
    .sort({ eventTime: -1 })
    .limit(auditExportRowLimit)
  const presented = await presentAuditEvents(events)
  await recordAuditExport(user, query.applicationId, presented.length)

  return toAuditCsv(presented)
}

async function auditSearchFilter(user: PublicUser, query: AuditSearchQuery) {
  const filter: Record<string, unknown> = {
    ...eventTimeFilter(query),
  }

  if (query.applicationId) {
    await loadApplicationAccess(user, query.applicationId, 'read')
    filter.applicationId = query.applicationId
  } else if (user.role !== 'super_admin') {
    throw new HttpError(400, 'Select an application to search audit events.')
  } else {
    const applications = await listVisibleApplications(user)
    filter.applicationId = {
      $in: applications.map((application) => application._id),
    }
  }

  if (query.environmentId) {
    if (!isObjectId(query.environmentId)) {
      throw new HttpError(400, 'Enter a valid environment id.')
    }
    filter.environmentId = query.environmentId
  }

  if (query.actorId?.trim()) {
    filter['actor.id'] = query.actorId.trim()
  }
  if (query.action?.trim()) {
    filter.action = query.action.trim()
  }
  if (query.entityType?.trim()) {
    filter['entity.type'] = query.entityType.trim()
  }
  if (query.entityId?.trim()) {
    filter['entity.id'] = query.entityId.trim()
  }
  if (query.correlationId?.trim()) {
    filter['context.requestId'] = query.correlationId.trim()
  }

  return filter
}

function eventTimeFilter(query: AuditSearchQuery) {
  const eventTime: { $gte?: Date; $lte?: Date } = {}
  if (query.from) {
    eventTime.$gte = parseAuditDate(query.from, 'start')
  }
  if (query.to) {
    eventTime.$lte = parseAuditDate(query.to, 'end')
  }

  return Object.keys(eventTime).length > 0 ? { eventTime } : {}
}

function parseAuditDate(value: string, boundary: 'start' | 'end'): Date {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, 'Enter a valid audit date.')
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value) && boundary === 'end') {
    parsed.setUTCHours(23, 59, 59, 999)
  }

  return parsed
}

function normalizePage(page: number | undefined): number {
  if (page === undefined) {
    return 1
  }
  if (!Number.isInteger(page) || page < 1) {
    throw new HttpError(400, 'Enter a valid page number.')
  }
  return page
}

function normalizePageSize(pageSize: number | undefined): number {
  if (pageSize === undefined) {
    return defaultPageSize
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > maxPageSize) {
    throw new HttpError(400, 'Enter a page size between 1 and 100.')
  }
  return pageSize
}

async function presentAuditEvents(
  events: Array<InstanceType<typeof AuditEvent>>,
): Promise<PublicAuditEvent[]> {
  const applicationIds = [
    ...new Set(events.map((event) => String(event.applicationId))),
  ]
  const environmentIds = [
    ...new Set(
      events
        .map((event) => (event.environmentId ? String(event.environmentId) : ''))
        .filter((environmentId) => environmentId.length > 0),
    ),
  ]
  const [applications, environments] = await Promise.all([
    Application.find({ _id: { $in: applicationIds } }),
    Environment.find({ _id: { $in: environmentIds } }),
  ])
  const applicationsById = new Map(
    applications.map((application) => [String(application._id), application]),
  )
  const environmentNames = new Map(
    environments.map((environment) => [
      String(environment._id),
      environment.name,
    ]),
  )

  return events.flatMap((event) => {
    const application = applicationsById.get(String(event.applicationId))
    if (!application) {
      return []
    }

    return [
      toPublicAuditEvent(
        event,
        application,
        event.environmentId
          ? (environmentNames.get(String(event.environmentId)) ?? '')
          : '',
      ),
    ]
  })
}

async function recordAuditExport(
  user: PublicUser,
  applicationId: string,
  exportedCount: number,
): Promise<void> {
  await AuditEvent.create({
    eventId: `cms-export-${user.id}-${Date.now()}`,
    applicationId,
    environmentId: null,
    actor: { id: user.id, type: 'USER' },
    action: 'EXPORT',
    category: 'ACCESS',
    entity: { type: 'AUDIT_EXPORT', id: applicationId },
    summary: `Exported ${exportedCount} audit events`,
    changes: {},
    context: {},
    eventTime: new Date(),
    receivedAt: new Date(),
  })
}

function toAuditCsv(events: PublicAuditEvent[]): string {
  const header = [
    'eventTime',
    'receivedAt',
    'application',
    'environment',
    'eventId',
    'actorId',
    'actorType',
    'action',
    'category',
    'entityType',
    'entityId',
    'summary',
    'correlationId',
  ]
  const rows = events.map((event) =>
    [
      event.eventTime,
      event.receivedAt,
      event.appCode,
      event.environmentName,
      event.eventId,
      event.actor.id,
      event.actor.type,
      event.action,
      event.category,
      event.entity.type,
      event.entity.id,
      event.summary,
      event.context.requestId ?? '',
    ]
      .map(csvCell)
      .join(','),
  )

  return [header.join(','), ...rows].join('\n')
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`
  }
  return value
}
