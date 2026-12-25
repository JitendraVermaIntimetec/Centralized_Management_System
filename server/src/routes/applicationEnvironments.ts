import { Router } from 'express'
import { z } from 'zod'
import {
  findApplicationOrThrow,
  readRouteParam,
} from '../http/applicationLookup.js'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError } from '../http/objectId.js'
import { requireApplicationAccess } from '../middleware/requireApplicationAccess.js'
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js'
import { Environment, toPublicEnvironment } from '../models/environment.js'

const createEnvironmentSchema = z.object({
  name: z.string().trim().min(1, 'Environment name is required.'),
})

export const applicationEnvironmentsRouter = Router({ mergeParams: true })

applicationEnvironmentsRouter.get(
  '/',
  requireApplicationAccess('read'),
  async (request, response, next) => {
    try {
      const application = await findApplicationOrThrow(
        readRouteParam(request.params, 'applicationId', 'application id'),
      )
      const environments = await Environment.find({
        applicationId: application._id,
      }).sort({ name: 1 })

      response.json({
        environments: environments.map(toPublicEnvironment),
      })
    } catch (error) {
      next(error)
    }
  },
)

applicationEnvironmentsRouter.post(
  '/',
  requireSuperAdmin,
  async (request, response, next) => {
    try {
      const application = await findApplicationOrThrow(
        readRouteParam(request.params, 'applicationId', 'application id'),
      )
      const input = createEnvironmentSchema.parse(request.body)
      const environment = await Environment.create({
        applicationId: application._id,
        name: input.name,
        status: 'active',
      })

      response
        .status(201)
        .json({ environment: toPublicEnvironment(environment) })
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        next(
          new HttpError(
            409,
            'An environment with this name already exists for the application.',
          ),
        )
        return
      }
      next(error)
    }
  },
)
