import { HttpError } from '../http/errors.js'
import { findApplicationOrThrow } from '../http/applicationLookup.js'
import type { ApplicationDocument } from '../models/application.js'
import type { PublicUser } from '../models/user.js'
import { applicationRepository } from '../repositories/applicationRepository.js'
import { membershipRepository } from '../repositories/membershipRepository.js'

export type ApplicationAccess = {
  application: ApplicationDocument
  canWrite: boolean
}

export class ApplicationAccessService {
  async listVisibleApplications(user: PublicUser) {
    if (user.role === 'super_admin') {
      return applicationRepository.findAllSortedByName()
    }

    const memberships = await membershipRepository.findByUserId(user.id)
    const applicationIds = memberships.map(
      (membership) => membership.applicationId,
    )

    return applicationRepository.findByIds(applicationIds)
  }

  async loadApplicationAccess(
    user: PublicUser,
    applicationId: string,
    access: 'read' | 'write',
  ): Promise<ApplicationAccess> {
    const application = await findApplicationOrThrow(applicationId)

    if (user.role === 'super_admin') {
      return { application, canWrite: true }
    }

    const membership = await membershipRepository.findOne(
      user.id,
      application._id,
    )
    if (!membership) {
      throw new HttpError(403, 'You do not have access to this application.')
    }

    const canWrite = this.membershipCanWrite(membership.role)
    if (access === 'write' && !canWrite) {
      throw new HttpError(
        403,
        'Only an Application Admin can change configurations.',
      )
    }

    return { application, canWrite }
  }

  membershipCanWrite(role: string): boolean {
    return role === 'application_admin'
  }
}

export const applicationAccessService = new ApplicationAccessService()

export function listVisibleApplications(user: PublicUser) {
  return applicationAccessService.listVisibleApplications(user)
}

export function loadApplicationAccess(
  user: PublicUser,
  applicationId: string,
  access: 'read' | 'write',
): Promise<ApplicationAccess> {
  return applicationAccessService.loadApplicationAccess(
    user,
    applicationId,
    access,
  )
}

export function membershipCanWrite(role: string): boolean {
  return applicationAccessService.membershipCanWrite(role)
}
