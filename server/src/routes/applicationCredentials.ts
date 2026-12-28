import { Router } from 'express'
import { z } from 'zod'
import { readRouteParam } from '../http/applicationLookup.js'
import { requireUser } from '../http/requireUser.js'
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js'
import { credentialService } from '../services/credentialService.js'

const issueCredentialSchema = z.object({
  environmentIds: z
    .array(z.string().trim().min(1, 'Select at least one environment.'))
    .min(1, 'Select at least one environment.'),
  expiresAt: z.string().datetime('Enter a valid expiry time.').optional(),
})

export const applicationCredentialsRouter = Router({ mergeParams: true })

applicationCredentialsRouter.use(requireSuperAdmin)

applicationCredentialsRouter.get('/', async (request, response, next) => {
  try {
    const credentials = await credentialService.listForApplication(
      readRouteParam(request.params, 'applicationId', 'application id'),
    )
    response.json({ credentials })
  } catch (error) {
    next(error)
  }
})

applicationCredentialsRouter.post('/', async (request, response, next) => {
  try {
    const issued = await credentialService.issue(
      readRouteParam(request.params, 'applicationId', 'application id'),
      issueCredentialSchema.parse(request.body),
      requireUser(request.user).id,
    )
    response.status(201).json(issued)
  } catch (error) {
    next(error)
  }
})

applicationCredentialsRouter.post(
  '/:credentialId/rotate',
  async (request, response, next) => {
    try {
      const issued = await credentialService.rotate(
        readRouteParam(request.params, 'applicationId', 'application id'),
        readRouteParam(request.params, 'credentialId', 'credential id'),
        requireUser(request.user).id,
      )
      response.json(issued)
    } catch (error) {
      next(error)
    }
  },
)

applicationCredentialsRouter.post(
  '/:credentialId/revoke',
  async (request, response, next) => {
    try {
      const credential = await credentialService.revoke(
        readRouteParam(request.params, 'applicationId', 'application id'),
        readRouteParam(request.params, 'credentialId', 'credential id'),
        requireUser(request.user).id,
      )
      response.json({ credential })
    } catch (error) {
      next(error)
    }
  },
)
