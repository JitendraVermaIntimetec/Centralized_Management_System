import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { HttpError } from '../http/errors.js'
import { requireUser } from '../http/requireUser.js'
import { requireApplicationCredential } from '../middleware/requireApplicationCredential.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireCredentialScope } from '../middleware/requireCredentialScope.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js'
import { auditIngestionService } from '../services/auditIngestion.js'
import {
  auditRejectionQuerySchema,
  auditRejectionSearchService,
} from '../services/auditRejectionSearch.js'
import {
  auditSearchQuerySchema,
  auditSearchService,
} from '../services/auditSearch.js'

const auditIngestRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many audit events. Try again later.' } },
})

export const auditEventsRouter = Router()

auditEventsRouter.post(
  '/',
  auditIngestRateLimit,
  requireDatabase,
  requireApplicationCredential,
  requireCredentialScope('audit:write'),
  async (request, response, next) => {
    try {
      const credential = request.applicationCredential
      if (!credential) {
        throw new HttpError(401, 'Application credential is invalid.')
      }

      const result = await auditIngestionService.ingestAuditEventForCredential(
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
      const result = await auditSearchService.searchAuditEventsForUser(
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
  '/rejections',
  requireDatabase,
  requireAuth,
  requireSuperAdmin,
  async (request, response, next) => {
    try {
      const result = await auditRejectionSearchService.listForSuperAdmin(
        requireUser(request.user),
        auditRejectionQuerySchema.parse(request.query),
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
      const csv = await auditSearchService.exportAuditEventsForUser(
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
      const event = await auditSearchService.getAuditEventForUser(
        requireUser(request.user),
        String(request.params.auditEventId),
      )
      response.json({ event })
    } catch (error) {
      next(error)
    }
  },
)
