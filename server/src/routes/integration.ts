import { Router } from 'express'
import { HttpError } from '../http/errors.js'
import { requireApplicationCredential } from '../middleware/requireApplicationCredential.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { integrationService } from '../services/integrationService.js'

export const integrationRouter = Router()

integrationRouter.get(
  '/connection',
  requireDatabase,
  requireApplicationCredential,
  async (request, response, next) => {
    try {
      const credential = request.applicationCredential
      if (!credential) {
        throw new HttpError(401, 'Application credential is invalid.')
      }

      response.json(await integrationService.getConnection(credential))
    } catch (error) {
      next(error)
    }
  },
)
