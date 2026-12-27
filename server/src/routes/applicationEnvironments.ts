import { Router } from 'express'
import { z } from 'zod'
import { readRouteParam } from '../http/applicationLookup.js'
import {
  requireApplicationAccess,
  requireLoadedApplication,
} from '../middleware/requireApplicationAccess.js'
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js'
import { environmentService } from '../services/environmentService.js'

const createEnvironmentSchema = z.object({
  name: z.string().trim().min(1, 'Environment name is required.'),
})

export const applicationEnvironmentsRouter = Router({ mergeParams: true })

applicationEnvironmentsRouter.get(
  '/',
  requireApplicationAccess('read'),
  async (request, response, next) => {
    try {
      const { application } = requireLoadedApplication(request)
      const environments = await environmentService.listForApplication(
        application._id,
      )

      response.json({ environments })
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
      const input = createEnvironmentSchema.parse(request.body)
      const environment = await environmentService.create(
        readRouteParam(request.params, 'applicationId', 'application id'),
        input.name,
      )

      response.status(201).json({ environment })
    } catch (error) {
      next(error)
    }
  },
)
