import { HttpError } from '../http/errors.js'
import { findApplicationOrThrow } from '../http/applicationLookup.js'
import { Application } from '../models/application.js'
import { Membership } from '../models/membership.js'
import type { PublicUser } from '../models/user.js'

export type ApplicationAccess = {
  application: InstanceType<typeof Application>
  canWrite: boolean
}

export async function listVisibleApplications(user: PublicUser) {
  if (user.role === 'super_admin') {
    return Application.find().sort({ name: 1 })
  }

  const memberships = await Membership.find({ userId: user.id })
  const applicationIds = memberships.map(
    (membership) => membership.applicationId,
  )

  return Application.find({ _id: { $in: applicationIds } }).sort({ name: 1 })
}

export async function loadApplicationAccess(
  user: PublicUser,
  applicationId: string,
  access: 'read' | 'write',
): Promise<ApplicationAccess> {
  const application = await findApplicationOrThrow(applicationId)

  if (user.role === 'super_admin') {
    return { application, canWrite: true }
  }

  const membership = await Membership.findOne({
    userId: user.id,
    applicationId: application._id,
  })
  if (!membership) {
    throw new HttpError(403, 'You do not have access to this application.')
  }

  const canWrite = membershipCanWrite(membership.role)
  if (access === 'write' && !canWrite) {
    throw new HttpError(
      403,
      'Only an Application Admin can change configurations.',
    )
  }

  return { application, canWrite }
}

export function membershipCanWrite(role: string): boolean {
  return role === 'application_admin'
}
