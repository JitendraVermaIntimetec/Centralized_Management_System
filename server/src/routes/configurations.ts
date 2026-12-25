import { Router } from 'express'
import { z } from 'zod'
import { readRouteParam } from '../http/applicationLookup.js'
import { HttpError } from '../http/errors.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { configurationStatuses } from '../models/configuration.js'
import {
  updateConfigurationForUser,
  updateConfigurationStatusForUser,
} from '../services/configurations.js'

const updateConfigurationSchema = z.object({
  value: z.unknown().optional(),
  description: z.string().trim().optional(),
  changeReason: z.string().trim().optional(),
})

const updateConfigurationStatusSchema = z.object({
  status: z.enum(configurationStatuses, 'Select a valid configuration status.'),
})

export const configurationsRouter = Router()

configurationsRouter.use(requireDatabase, requireAuth)

configurationsRouter.put('/:configurationId', async (request, response, next) => {
  try {
    const configuration = await updateConfigurationForUser(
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
      const configuration = await updateConfigurationStatusForUser(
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

function requireUser(user: Express.Request['user']) {
  if (!user) {
    throw new HttpError(401, 'Sign in to continue.')
  }

  return user
}
