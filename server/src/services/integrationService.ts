import { HttpError } from '../http/errors.js'
import type { AuthenticatedCredential } from '../middleware/requireApplicationCredential.js'
import { applicationRepository } from '../repositories/applicationRepository.js'
import { environmentRepository } from '../repositories/environmentRepository.js'

export class IntegrationService {
  async getConnection(credential: AuthenticatedCredential) {
    const application = await applicationRepository.findById(
      credential.applicationId,
    )
    if (!application || application.status !== 'active') {
      throw new HttpError(401, 'Application credential is invalid.')
    }

    const environments =
      await environmentRepository.findActiveByIdsForApplication(
        application._id,
        credential.environmentIds,
      )

    return {
      application: application.appCode,
      environments: environments.map((environment) => environment.name),
      scopes: credential.scopes,
    }
  }
}

export const integrationService = new IntegrationService()
