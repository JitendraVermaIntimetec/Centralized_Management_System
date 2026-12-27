import { Router } from 'express'
import { z } from 'zod'
import { readRouteParam } from '../http/applicationLookup.js'
import { requireUser } from '../http/requireUser.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js'
import { applicationStatuses } from '../models/application.js'
import { applicationRoles } from '../models/user.js'
import { applicationService } from '../services/applicationService.js'
import { applicationConfigurationsRouter } from './applicationConfigurations.js'
import { applicationCredentialsRouter } from './applicationCredentials.js'
import { applicationEnvironmentsRouter } from './applicationEnvironments.js'
import { applicationGroupsRouter } from './applicationGroups.js'
import { applicationShareGrantsRouter } from './applicationShareGrants.js'

const registerApplicationSchema = z.object({
  appCode: z.string().trim().min(1, 'Application code is required.'),
  name: z.string().trim().min(1, 'Application name is required.'),
  description: z.string().trim().optional(),
})

const mapMemberSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  role: z.enum(applicationRoles, 'Select a valid application role.'),
})

const updateApplicationSchema = z
  .object({
    name: z.string().trim().min(1, 'Application name is required.').optional(),
    description: z.string().trim().optional(),
    status: z.enum(applicationStatuses, 'Select a valid application status.').optional(),
    appCode: z.never('Application code cannot be changed.').optional(),
  })
  .refine(
    (input) =>
      input.name !== undefined ||
      input.description !== undefined ||
      input.status !== undefined,
    'Provide a name, description, or status to update.',
  )

export const applicationsRouter = Router()

applicationsRouter.use(requireDatabase, requireAuth)

applicationsRouter.get('/', async (request, response, next) => {
  try {
    const applications = await applicationService.listVisible(
      requireUser(request.user),
    )
    response.json({ applications })
  } catch (error) {
    next(error)
  }
})

applicationsRouter.post('/', requireSuperAdmin, async (request, response, next) => {
  try {
    const input = registerApplicationSchema.parse(request.body)
    const application = await applicationService.register({
      ...input,
      createdBy: request.user?.id,
    })
    response.status(201).json({ application })
  } catch (error) {
    next(error)
  }
})

applicationsRouter.use(
  '/:applicationId/environments/:environmentId/configurations',
  applicationConfigurationsRouter,
)
applicationsRouter.use(
  '/:applicationId/environments',
  applicationEnvironmentsRouter,
)
applicationsRouter.use(
  '/:applicationId/credentials',
  applicationCredentialsRouter,
)
applicationsRouter.use('/:applicationId/groups', applicationGroupsRouter)
applicationsRouter.use(
  '/:applicationId/share-grants',
  applicationShareGrantsRouter,
)

applicationsRouter.get('/:applicationId', async (request, response, next) => {
  try {
    const application = await applicationService.getForUser(
      requireUser(request.user),
      readRouteParam(request.params, 'applicationId', 'application id'),
    )
    response.json({ application })
  } catch (error) {
    next(error)
  }
})

applicationsRouter.patch(
  '/:applicationId',
  requireSuperAdmin,
  async (request, response, next) => {
    try {
      const application = await applicationService.update(
        readRouteParam(request.params, 'applicationId', 'application id'),
        updateApplicationSchema.parse(request.body),
      )
      response.json({ application })
    } catch (error) {
      next(error)
    }
  },
)

applicationsRouter.post(
  '/:applicationId/members',
  requireSuperAdmin,
  async (request, response, next) => {
    try {
      const membership = await applicationService.mapMember(
        readRouteParam(request.params, 'applicationId', 'application id'),
        mapMemberSchema.parse(request.body),
        request.user?.id,
      )
      response.status(201).json({ membership })
    } catch (error) {
      next(error)
    }
  },
)
