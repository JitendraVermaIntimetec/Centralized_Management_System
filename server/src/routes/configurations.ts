import { Router } from 'express'
import { z } from 'zod'
import { readRouteParam } from '../http/applicationLookup.js'
import { requireUser } from '../http/requireUser.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { configurationStatuses } from '../models/configuration.js'
import { configurationHistoryService } from '../services/configurationHistory.js'
import { configurationService } from '../services/configurations.js'

const updateConfigurationSchema = z.object({
  value: z.unknown().optional(),
  description: z.string().trim().optional(),
  changeReason: z.string().trim().optional(),
})

const updateConfigurationStatusSchema = z.object({
  status: z.enum(configurationStatuses, 'Select a valid configuration status.'),
})

const rollbackConfigurationSchema = z.object({
  version: z.number().int().positive('Select a valid version to restore.'),
  changeReason: z.string().trim().optional(),
})

const searchConfigurationHistorySchema = z.object({
  applicationId: z.string().trim().min(1, 'Select an application to search history.'),
  environmentId: z.string().trim().optional(),
  groupId: z.string().trim().optional(),
  q: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
})

export const configurationsRouter = Router()

configurationsRouter.use(requireDatabase, requireAuth)

configurationsRouter.get('/history', async (request, response, next) => {
  try {
    const results = await configurationHistoryService.searchConfigurationHistoryForUser(
      requireUser(request.user),
      searchConfigurationHistorySchema.parse(request.query),
    )

    response.json({ results })
  } catch (error) {
    next(error)
  }
})

configurationsRouter.get(
  '/:configurationId',
  async (request, response, next) => {
    try {
      const result = await configurationService.getConfigurationForUser(
        requireUser(request.user),
        readRouteParam(request.params, 'configurationId', 'configuration id'),
      )

      response.json(result)
    } catch (error) {
      next(error)
    }
  },
)

configurationsRouter.get(
  '/:configurationId/versions',
  async (request, response, next) => {
    try {
      const versions = await configurationHistoryService.listConfigurationVersionsForUser(
        requireUser(request.user),
        readRouteParam(request.params, 'configurationId', 'configuration id'),
      )

      response.json({ versions })
    } catch (error) {
      next(error)
    }
  },
)

configurationsRouter.post(
  '/:configurationId/rollback',
  async (request, response, next) => {
    try {
      const body = rollbackConfigurationSchema.parse(request.body)
      const configuration = await configurationService.rollbackConfigurationForUser(
        requireUser(request.user),
        readRouteParam(request.params, 'configurationId', 'configuration id'),
        configurationHistoryService.assertRollbackVersion(body.version),
        body.changeReason,
      )

      response.json({ configuration })
    } catch (error) {
      next(error)
    }
  },
)

configurationsRouter.put('/:configurationId', async (request, response, next) => {
  try {
    const configuration = await configurationService.updateConfigurationForUser(
      requireUser(request.user),
      readRouteParam(request.params, 'configurationId', 'configuration id'),
      updateConfigurationSchema.parse(request.body),
    )

    response.json({ configuration })
  } catch (error) {
    next(error)
  }
})

configurationsRouter.patch(
  '/:configurationId',
  async (request, response, next) => {
    try {
      const configuration = await configurationService.updateConfigurationStatusForUser(
        requireUser(request.user),
        readRouteParam(request.params, 'configurationId', 'configuration id'),
        updateConfigurationStatusSchema.parse(request.body).status,
      )

      response.json({ configuration })
    } catch (error) {
      next(error)
    }
  },
)
