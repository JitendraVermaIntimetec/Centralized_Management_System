import { Router } from 'express'
import { z } from 'zod'
import { readRouteParam } from '../http/applicationLookup.js'
import { HttpError } from '../http/errors.js'
import {
  requireApplicationAccess,
  requireLoadedApplication,
} from '../middleware/requireApplicationAccess.js'
import { configurationDataTypes } from '../models/configuration.js'
import {
  createEnvironmentConfiguration,
  listEnvironmentConfigurations,
} from '../services/configurations.js'

const createConfigurationSchema = z.object({
  groupId: z.string().trim().min(1, 'Select a configuration group.'),
  key: z.string().trim().min(1, 'Configuration key is required.'),
  dataType: z.enum(configurationDataTypes, 'Select a valid data type.'),
  value: z.unknown(),
  description: z.string().trim().optional(),
  changeReason: z.string().trim().optional(),
})

export const applicationConfigurationsRouter = Router({ mergeParams: true })

applicationConfigurationsRouter.get(
  '/',
  requireApplicationAccess('read'),
  async (request, response, next) => {
    try {
      const { application, canWrite } = requireLoadedApplication(request)
      const configurations = await listEnvironmentConfigurations(
        String(application._id),
        readRouteParam(request.params, 'environmentId', 'environment id'),
      )

      response.json({
        configurations,
        canWrite,
      })
    } catch (error) {
      next(error)
    }
  },
)

applicationConfigurationsRouter.post(
  '/',
  requireApplicationAccess('write'),
  async (request, response, next) => {
    try {
      const { application } = requireLoadedApplication(request)
      const createdBy = request.user?.id
      if (!createdBy) {
        throw new HttpError(401, 'Sign in to continue.')
      }

      const configuration = await createEnvironmentConfiguration(
        String(application._id),
        readRouteParam(request.params, 'environmentId', 'environment id'),
        createdBy,
        createConfigurationSchema.parse(request.body),
      )

      response.status(201).json({ configuration })
    } catch (error) {
      next(error)
    }
  },
)
