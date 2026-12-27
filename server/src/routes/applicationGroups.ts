import { Router } from 'express'
import { z } from 'zod'
import {
  requireApplicationAccess,
  requireLoadedApplication,
} from '../middleware/requireApplicationAccess.js'
import { configurationGroupService } from '../services/configurationGroups.js'

const createGroupSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required.'),
  description: z.string().trim().optional(),
})

export const applicationGroupsRouter = Router({ mergeParams: true })

applicationGroupsRouter.get(
  '/',
  requireApplicationAccess('read'),
  async (request, response, next) => {
    try {
      const { application, canWrite } = requireLoadedApplication(request)
      const groups = await configurationGroupService.listConfigurationGroups(
        application._id,
      )

      response.json({
        groups,
        canWrite,
      })
    } catch (error) {
      next(error)
    }
  },
)

applicationGroupsRouter.post(
  '/',
  requireApplicationAccess('write'),
  async (request, response, next) => {
    try {
      const { application } = requireLoadedApplication(request)
      const input = createGroupSchema.parse(request.body)
      const group = await configurationGroupService.createConfigurationGroup(
        application._id,
        input,
      )

      response.status(201).json({ group })
    } catch (error) {
      next(error)
    }
  },
)
