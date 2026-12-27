import { Router } from 'express'
import { apiSecretService } from '../auth/apiSecret.js'
import { HttpError } from '../http/errors.js'
import { requireApplicationCredential } from '../middleware/requireApplicationCredential.js'
import { requireCredentialScope } from '../middleware/requireCredentialScope.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { machineConfigurationService } from '../services/machineConfigurations.js'

export const machineConfigurationsRouter = Router()

machineConfigurationsRouter.use((request, _response, next) => {
  if (!apiSecretService.readBearer(request.headers.authorization)) {
    next('router')
    return
  }

  next()
})

machineConfigurationsRouter.get(
  '/:appCode/environments/:environmentName/configurations',
  requireDatabase,
  requireApplicationCredential,
  requireCredentialScope('configurations:read'),
  async (request, response, next) => {
    try {
      const credential = request.applicationCredential
      if (!credential) {
        throw new HttpError(401, 'Application credential is invalid.')
      }

      const snapshot = await machineConfigurationService.retrieveMachineConfigurations(
        credential,
        String(request.params.appCode),
        String(request.params.environmentName),
      )
      response.json(snapshot)
    } catch (error) {
      next(error)
    }
  },
)
