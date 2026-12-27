import { findApplicationOrThrow } from '../http/applicationLookup.js'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError } from '../http/objectId.js'
import {
  toPublicEnvironment,
  type PublicEnvironment,
} from '../models/environment.js'
import type { DocumentId } from '../repositories/ids.js'
import { environmentRepository } from '../repositories/environmentRepository.js'

export class EnvironmentService {
  async listForApplication(
    applicationId: DocumentId,
  ): Promise<PublicEnvironment[]> {
    const environments =
      await environmentRepository.findByApplication(applicationId)
    return environments.map(toPublicEnvironment)
  }

  async create(
    applicationId: string,
    name: string,
  ): Promise<PublicEnvironment> {
    const application = await findApplicationOrThrow(applicationId)
    try {
      const environment = await environmentRepository.create({
        applicationId: application._id,
        name,
        status: 'active',
      })
      return toPublicEnvironment(environment)
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new HttpError(
          409,
          'An environment with this name already exists for the application.',
        )
      }
      throw error
    }
  }
}

export const environmentService = new EnvironmentService()
