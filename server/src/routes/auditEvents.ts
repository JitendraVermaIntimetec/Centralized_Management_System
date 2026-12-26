import { Router } from 'express'
import { z } from 'zod'
import { HttpError } from '../http/errors.js'
import { requireUser } from '../http/requireUser.js'
import { requireApplicationCredential } from '../middleware/requireApplicationCredential.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireCredentialScope } from '../middleware/requireCredentialScope.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { ingestAuditEventForCredential } from '../services/auditIngestion.js'
import {
  exportAuditEventsForUser,
  getAuditEventForUser,
  searchAuditEventsForUser,
} from '../services/auditSearch.js'

const auditSearchQuerySchema = z.object({
  applicationId: z.string().trim().optional(),
  environmentId: z.string().trim().optional(),
  actorId: z.string().trim().optional(),
  action: z.string().trim().optional(),
  entityType: z.string().trim().optional(),
  entityId: z.string().trim().optional(),
  correlationId: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().optional(),
  pageSize: z.coerce.number().int().optional(),
})

export const auditEventsRouter = Router()

auditEventsRouter.post(
  '/',
  requireDatabase,
  requireApplicationCredential,
  requireCredentialScope('audit:write'),
  async (request, response, next) => {
    try {
      const credential = request.applicationCredential
      if (!credential) {
        throw new HttpError(401, 'Application credential is invalid.')
      }

      const result = await ingestAuditEventForCredential(
        credential,
        request.body,
      )
      response.status(result.duplicate ? 200 : 201).json(result)
    } catch (error) {
      next(error)
    }
  },
)

auditEventsRouter.get(
  '/',
  requireDatabase,
  requireAuth,
  async (request, response, next) => {
    try {
      const result = await searchAuditEventsForUser(
        requireUser(request.user),
        auditSearchQuerySchema.parse(request.query),
      )
      response.json(result)
    } catch (error) {
      next(error)
    }
  },
)

auditEventsRouter.get(
  '/export',
  requireDatabase,
  requireAuth,
  async (request, response, next) => {
    try {
      const csv = await exportAuditEventsForUser(
        requireUser(request.user),
        auditSearchQuerySchema.parse(request.query),
      )
      response.setHeader('Content-Type', 'text/csv; charset=utf-8')
      response.setHeader(
        'Content-Disposition',
        'attachment; filename="audit-events.csv"',
      )
      response.send(csv)
    } catch (error) {
      next(error)
    }
  },
)

auditEventsRouter.get(
  '/:auditEventId',
  requireDatabase,
  requireAuth,
  async (request, response, next) => {
    try {
      const event = await getAuditEventForUser(
        requireUser(request.user),
        String(request.params.auditEventId),
      )
      response.json({ event })
    } catch (error) {
      next(error)
    }
  },
)
