import { Router } from 'express'
import { HttpError } from '../http/errors.js'
import { requireApplicationCredential } from '../middleware/requireApplicationCredential.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { Application } from '../models/application.js'
import { Environment } from '../models/environment.js'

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

      const application = await Application.findById(credential.applicationId)
      if (!application || application.status !== 'active') {
        throw new HttpError(401, 'Application credential is invalid.')
      }

      const environments = await Environment.find({
        _id: { $in: credential.environmentIds },
        applicationId: application._id,
        status: 'active',
      }).sort({ name: 1 })

      response.json({
        application: application.appCode,
        environments: environments.map((environment) => environment.name),
        scopes: credential.scopes,
      })
    } catch (error) {
      next(error)
    }
  },
)
