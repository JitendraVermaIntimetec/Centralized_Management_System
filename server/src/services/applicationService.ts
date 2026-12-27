import { findApplicationOrThrow } from '../http/applicationLookup.js'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError } from '../http/objectId.js'
import {
  toPublicApplication,
  type ApplicationStatus,
  type PublicApplication,
} from '../models/application.js'
import type { ApplicationRole } from '../models/user.js'
import { membershipRepository } from '../repositories/membershipRepository.js'
import { userRepository } from '../repositories/userRepository.js'
import { applicationRepository } from '../repositories/applicationRepository.js'
import { applicationAccessService } from './applicationAccess.js'
import type { PublicUser } from '../models/user.js'

export class ApplicationService {
  async listVisible(user: PublicUser): Promise<PublicApplication[]> {
    const applications =
      await applicationAccessService.listVisibleApplications(user)
    return applications.map(toPublicApplication)
  }

  async register(input: {
    appCode: string
    name: string
    description?: string
    createdBy: string | undefined
  }): Promise<PublicApplication> {
    try {
      const application = await applicationRepository.create({
        appCode: input.appCode,
        name: input.name,
        description: input.description ?? '',
        status: 'active',
        createdBy: input.createdBy,
      })
      return toPublicApplication(application)
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new HttpError(409, 'An application with this code already exists.')
      }
      throw error
    }
  }

  async getForUser(
    user: PublicUser,
    applicationId: string,
  ): Promise<PublicApplication> {
    const access = await applicationAccessService.loadApplicationAccess(
      user,
      applicationId,
      'read',
    )
    return toPublicApplication(access.application)
  }

  async update(
    applicationId: string,
    input: {
      name?: string
      description?: string
      status?: ApplicationStatus
    },
  ): Promise<PublicApplication> {
    const application = await findApplicationOrThrow(applicationId)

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
    return toPublicApplication(application)
  }

  async mapMember(
    applicationId: string,
    input: { email: string; role: ApplicationRole },
    createdBy: string | undefined,
  ) {
    const application = await findApplicationOrThrow(applicationId)
    const user = await userRepository.findByEmail(input.email)
    if (!user) {
      throw new HttpError(404, 'No user exists with that email.')
    }

    try {
      const membership = await membershipRepository.create({
        userId: user._id,
        applicationId: application._id,
        role: input.role,
        createdBy,
      })

      return {
        applicationId: String(application._id),
        appCode: application.appCode,
        applicationName: application.name,
        role: membership.role,
        userId: String(user._id),
        email: user.email,
      }
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new HttpError(
          409,
          'This user is already mapped to that application.',
        )
      }
      throw error
    }
  }
}

export const applicationService = new ApplicationService()
