import { Router } from 'express'
import { z } from 'zod'
import { readRouteParam } from '../http/applicationLookup.js'
import { requireUser } from '../http/requireUser.js'
import {
  requireApplicationAccess,
  requireLoadedApplication,
} from '../middleware/requireApplicationAccess.js'
import { shareGrantStatuses } from '../models/configurationShareGrant.js'
import { configurationShareGrantService } from '../services/configurationShareGrants.js'

const createShareGrantSchema = z.object({
  targetApplicationId: z.string().trim().min(1, 'Select a target application.'),
  environmentId: z.string().trim().min(1, 'Select an environment.'),
  groupId: z.string().trim().optional(),
  configurationIds: z.array(z.string().trim()).optional(),
})

const updateShareGrantStatusSchema = z.object({
  status: z.enum(shareGrantStatuses, 'Select a valid share grant status.'),
})

export const applicationShareGrantsRouter = Router({ mergeParams: true })

applicationShareGrantsRouter.get(
  '/targets',
  requireApplicationAccess('write'),
  async (request, response, next) => {
    try {
      const { application } = requireLoadedApplication(request)
      const targets = await configurationShareGrantService.listShareTargetsForUser(
        requireUser(request.user),
        String(application._id),
      )
      response.json({ targets })
    } catch (error) {
      next(error)
    }
  },
)

applicationShareGrantsRouter.get(
  '/',
  requireApplicationAccess('read'),
  async (request, response, next) => {
    try {
      const { application, canWrite } = requireLoadedApplication(request)
      const grants = await configurationShareGrantService.listShareGrantsForUser(
        requireUser(request.user),
        String(application._id),
      )
      response.json({ grants, canWrite })
    } catch (error) {
      next(error)
    }
  },
)

applicationShareGrantsRouter.post(
  '/',
  requireApplicationAccess('write'),
  async (request, response, next) => {
    try {
      const { application } = requireLoadedApplication(request)
      const grant = await configurationShareGrantService.createShareGrantForUser(
        requireUser(request.user),
        String(application._id),
        createShareGrantSchema.parse(request.body),
      )
      response.status(201).json({ grant })
    } catch (error) {
      next(error)
    }
  },
)

applicationShareGrantsRouter.patch(
  '/:grantId',
  requireApplicationAccess('write'),
  async (request, response, next) => {
    try {
      const { application } = requireLoadedApplication(request)
      const grant = await configurationShareGrantService.updateShareGrantStatusForUser(
        requireUser(request.user),
        String(application._id),
        readRouteParam(request.params, 'grantId', 'share grant id'),
        updateShareGrantStatusSchema.parse(request.body).status,
      )
      response.json({ grant })
    } catch (error) {
      next(error)
    }
  },
)
