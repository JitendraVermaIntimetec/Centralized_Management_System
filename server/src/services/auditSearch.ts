import { z } from 'zod'
import { HttpError } from '../http/errors.js'
import { isObjectId } from '../http/objectId.js'
import {
  auditCategories,
  type AuditEventDocument,
  type PublicAuditEvent,
} from '../models/auditEvent.js'
import type { PublicUser } from '../models/user.js'
import { applicationRepository } from '../repositories/applicationRepository.js'
import { auditEventRepository } from '../repositories/auditEventRepository.js'
import { environmentRepository } from '../repositories/environmentRepository.js'
import { applicationAccessService } from './applicationAccess.js'
import { auditEventPresenter } from './auditPresentation.js'

export const auditExportRowLimit = 1000

export const auditSearchQuerySchema = z.object({
  applicationId: z.string().trim().optional(),
  environmentId: z.string().trim().optional(),
  actorId: z.string().trim().optional(),
  action: z.string().trim().optional(),
  category: z
    .union([
      z.literal(''),
      z.enum(auditCategories, 'Select a valid event category.'),
    ])
    .optional()
    .transform((value) => (value ? value : undefined)),
  entityType: z.string().trim().optional(),
  entityId: z.string().trim().optional(),
  correlationId: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce
    .number()
    .int()
    .min(1, 'Enter a valid page number.')
    .default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1, 'Enter a page size between 1 and 100.')
    .max(100, 'Enter a page size between 1 and 100.')
    .default(25),
})

export type AuditSearchQuery = z.infer<typeof auditSearchQuerySchema>

export type AuditSearchResult = {
  events: PublicAuditEvent[]
  page: number
  pageSize: number
  total: number
}

export class AuditSearchService {
  async searchAuditEventsForUser(
    user: PublicUser,
    query: AuditSearchQuery,
  ): Promise<AuditSearchResult> {
    const filter = await this.auditSearchFilter(user, query)
    const [events, total] = await Promise.all([
      auditEventRepository.findPage(
        filter,
        (query.page - 1) * query.pageSize,
        query.pageSize,
      ),
      auditEventRepository.count(filter),
    ])

    return {
      events: await this.presentAuditEvents(events),
      page: query.page,
      pageSize: query.pageSize,
      total,
    }
  }

  async getAuditEventForUser(
    user: PublicUser,
    auditEventId: string,
  ): Promise<PublicAuditEvent> {
    if (!isObjectId(auditEventId)) {
      throw new HttpError(400, 'Enter a valid audit event id.')
    }

    const event = await auditEventRepository.findById(auditEventId)
    if (!event) {
      throw new HttpError(404, 'Audit event was not found.')
    }

    if (!event.applicationId) {
      if (user.role !== 'super_admin') {
        throw new HttpError(403, 'You do not have access to this application.')
      }
    } else {
      await applicationAccessService.loadApplicationAccess(
        user,
        String(event.applicationId),
        'read',
      )
    }
    const [presented] = await this.presentAuditEvents([event])
    if (!presented) {
      throw new HttpError(404, 'Audit event was not found.')
    }

    return presented
  }

  async exportAuditEventsForUser(
    user: PublicUser,
    query: AuditSearchQuery,
  ): Promise<string> {
    if (!query.applicationId) {
      throw new HttpError(400, 'Select an application to export audit events.')
    }

    const filter = await this.auditSearchFilter(user, query)
    const total = await auditEventRepository.count(filter)
    if (total > auditExportRowLimit) {
      throw new HttpError(
        400,
        'Narrow your filters to export 1000 or fewer audit events.',
      )
    }

    const events = await auditEventRepository.findForExport(
      filter,
      auditExportRowLimit,
    )
    const presented = await this.presentAuditEvents(events)
    await this.recordAuditExport(user, query.applicationId, presented.length)

    return this.toAuditCsv(presented)
  }

  private async auditSearchFilter(user: PublicUser, query: AuditSearchQuery) {
    const filter: Record<string, unknown> = {
      ...this.eventTimeFilter(query),
    }

    if (query.applicationId) {
      await applicationAccessService.loadApplicationAccess(
        user,
        query.applicationId,
        'read',
      )
      filter.applicationId = query.applicationId
    } else if (user.role !== 'super_admin') {
      throw new HttpError(400, 'Select an application to search audit events.')
    } else {
      const applications =
        await applicationAccessService.listVisibleApplications(user)
      filter.$or = [
        {
          applicationId: {
            $in: applications.map((application) => application._id),
          },
        },
        { applicationId: null },
      ]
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
    if (query.category) {
      filter.category = query.category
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

  private eventTimeFilter(query: AuditSearchQuery) {
    const eventTime: { $gte?: Date; $lte?: Date } = {}
    if (query.from) {
      eventTime.$gte = this.parseAuditDate(query.from)
    }
    if (query.to) {
      eventTime.$lte = this.parseAuditDate(query.to)
    }

    return Object.keys(eventTime).length > 0 ? { eventTime } : {}
  }

  private parseAuditDate(value: string): Date {
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) {
      throw new HttpError(400, 'Enter a valid audit date.')
    }

    return parsed
  }

  private async presentAuditEvents(
    events: AuditEventDocument[],
  ): Promise<PublicAuditEvent[]> {
    const applicationIds = [
      ...new Set(
        events
          .map((event) =>
            event.applicationId ? String(event.applicationId) : '',
          )
          .filter((applicationId) => applicationId.length > 0),
      ),
    ]
    const environmentIds = [
      ...new Set(
        events
          .map((event) => (event.environmentId ? String(event.environmentId) : ''))
          .filter((environmentId) => environmentId.length > 0),
      ),
    ]
    const [applications, environments] = await Promise.all([
      applicationRepository.findByIds(applicationIds),
      environmentRepository.findByIds(environmentIds),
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
      const application = event.applicationId
        ? applicationsById.get(String(event.applicationId))
        : { name: 'CMS', appCode: 'CMS' }
      if (!application) {
        return []
      }

      return [
        auditEventPresenter.toPublic(
          event,
          application,
          event.environmentId
            ? (environmentNames.get(String(event.environmentId)) ?? '')
            : '',
        ),
      ]
    })
  }

  private async recordAuditExport(
    user: PublicUser,
    applicationId: string,
    exportedCount: number,
  ): Promise<void> {
    await auditEventRepository.create({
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

  private toAuditCsv(events: PublicAuditEvent[]): string {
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
        .map((value) => this.csvCell(value))
        .join(','),
    )

    return [header.join(','), ...rows].join('\n')
  }

  private csvCell(value: string): string {
    const sanitized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
    if (/[",\n\r]/.test(sanitized)) {
      return `"${sanitized.replaceAll('"', '""')}"`
    }
    return sanitized
  }
}

export const auditSearchService = new AuditSearchService()

export function searchAuditEventsForUser(
  user: PublicUser,
  query: AuditSearchQuery,
): Promise<AuditSearchResult> {
  return auditSearchService.searchAuditEventsForUser(user, query)
}

export function getAuditEventForUser(
  user: PublicUser,
  auditEventId: string,
): Promise<PublicAuditEvent> {
  return auditSearchService.getAuditEventForUser(user, auditEventId)
}

export function exportAuditEventsForUser(
  user: PublicUser,
  query: AuditSearchQuery,
): Promise<string> {
  return auditSearchService.exportAuditEventsForUser(user, query)
}
