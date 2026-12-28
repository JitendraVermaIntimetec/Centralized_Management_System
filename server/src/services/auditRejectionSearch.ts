import { z } from 'zod'
import { HttpError } from '../http/errors.js'
import { isObjectId } from '../http/objectId.js'
import type { PublicUser } from '../models/user.js'
import { applicationRepository } from '../repositories/applicationRepository.js'
import { auditEventRejectionRepository } from '../repositories/auditEventRejectionRepository.js'

export const auditRejectionQuerySchema = z.object({
  applicationId: z.string().trim().optional(),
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

export type AuditRejectionQuery = z.infer<typeof auditRejectionQuerySchema>

export type PublicAuditRejection = {
  id: string
  applicationId: string
  applicationName: string
  appCode: string
  eventId: string
  reason: string
  receivedAt: string
}

export type AuditRejectionSearchResult = {
  rejections: PublicAuditRejection[]
  page: number
  pageSize: number
  total: number
}

export class AuditRejectionSearchService {
  async listForSuperAdmin(
    user: PublicUser,
    query: AuditRejectionQuery,
  ): Promise<AuditRejectionSearchResult> {
    if (user.role !== 'super_admin') {
      throw new HttpError(403, 'Only a Super Admin can do this.')
    }

    const filter = this.rejectionFilter(query)
    const [rejections, total] = await Promise.all([
      auditEventRejectionRepository.findPage(
        filter,
        (query.page - 1) * query.pageSize,
        query.pageSize,
      ),
      auditEventRejectionRepository.count(filter),
    ])
    const applications = await applicationRepository.findByIds(
      rejections.map((rejection) => rejection.applicationId),
    )
    const applicationsById = new Map(
      applications.map((application) => [String(application._id), application]),
    )

    return {
      rejections: rejections.flatMap((rejection) => {
        const application = applicationsById.get(String(rejection.applicationId))
        if (!application) {
          return []
        }

        return [
          {
            id: String(rejection._id),
            applicationId: String(rejection.applicationId),
            applicationName: application.name,
            appCode: application.appCode,
            eventId: rejection.eventId,
            reason: rejection.reason,
            receivedAt: rejection.receivedAt.toISOString(),
          },
        ]
      }),
      page: query.page,
      pageSize: query.pageSize,
      total,
    }
  }

  private rejectionFilter(query: AuditRejectionQuery) {
    if (!query.applicationId) {
      return {}
    }
    if (!isObjectId(query.applicationId)) {
      throw new HttpError(400, 'Enter a valid application id.')
    }
    return { applicationId: query.applicationId }
  }
}

export const auditRejectionSearchService = new AuditRejectionSearchService()
