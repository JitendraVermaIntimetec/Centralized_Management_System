import { Router } from 'express'
import { z } from 'zod'
import {
  findApplicationOrThrow,
  readRouteParam,
} from '../http/applicationLookup.js'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError } from '../http/objectId.js'
import { requireUser } from '../http/requireUser.js'
import {
  listVisibleApplications,
  loadApplicationAccess,
} from '../services/applicationAccess.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js'
import {
  Application,
  applicationStatuses,
  toPublicApplication,
} from '../models/application.js'
import { Membership } from '../models/membership.js'
import { applicationRoles, User } from '../models/user.js'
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
    const applications = await listVisibleApplications(requireUser(request.user))
    response.json({
      applications: applications.map(toPublicApplication),
    })
  } catch (error) {
    next(error)
  }
})

applicationsRouter.post('/', requireSuperAdmin, async (request, response, next) => {
  try {
    const input = registerApplicationSchema.parse(request.body)
    const application = await Application.create({
      appCode: input.appCode,
      name: input.name,
      description: input.description ?? '',
      status: 'active',
      createdBy: request.user?.id,
    })

    response.status(201).json({ application: toPublicApplication(application) })
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      next(new HttpError(409, 'An application with this code already exists.'))
      return
    }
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
    const access = await loadApplicationAccess(
      requireUser(request.user),
      readRouteParam(request.params, 'applicationId', 'application id'),
      'read',
    )
    response.json({ application: toPublicApplication(access.application) })
  } catch (error) {
    next(error)
  }
})

applicationsRouter.patch(
  '/:applicationId',
  requireSuperAdmin,
  async (request, response, next) => {
    try {
      const application = await findApplicationOrThrow(
        readRouteParam(request.params, 'applicationId', 'application id'),
      )
      const input = updateApplicationSchema.parse(request.body)

      if (input.name !== undefined) {
        application.name = input.name
      }
      if (input.description !== undefined) {
        application.description = input.description
      }
      if (input.status !== undefined) {
        application.status = input.status
      }

      await application.save()
      response.json({ application: toPublicApplication(application) })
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
      const application = await findApplicationOrThrow(
        readRouteParam(request.params, 'applicationId', 'application id'),
      )
      const input = mapMemberSchema.parse(request.body)

      const user = await User.findOne({ email: input.email.toLowerCase() })
      if (!user) {
        throw new HttpError(404, 'No user exists with that email.')
      }

      const membership = await Membership.create({
        userId: user._id,
        applicationId: application._id,
        role: input.role,
        createdBy: request.user?.id,
      })

      response.status(201).json({
        membership: {
          applicationId: String(application._id),
          appCode: application.appCode,
          applicationName: application.name,
          role: membership.role,
          userId: String(user._id),
          email: user.email,
        },
      })
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        next(
          new HttpError(
            409,
            'This user is already mapped to that application.',
          ),
        )
        return
      }
      next(error)
    }
  },
)
