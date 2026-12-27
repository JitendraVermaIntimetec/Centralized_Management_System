import { passwordHasher } from '../auth/password.js'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError, isObjectId } from '../http/objectId.js'
import type { PublicMembership } from '../models/membership.js'
import {
  toPublicUser,
  type ApplicationRole,
  type PublicUser,
} from '../models/user.js'
import { applicationRepository } from '../repositories/applicationRepository.js'
import { membershipRepository } from '../repositories/membershipRepository.js'
import { userRepository } from '../repositories/userRepository.js'

export type UserWithMemberships = PublicUser & {
  memberships: PublicMembership[]
}

export class UserService {
  async listUsersWithMemberships(): Promise<UserWithMemberships[]> {
    const [users, memberships, applications] = await Promise.all([
      userRepository.findAllSortedByName(),
      membershipRepository.findAll(),
      applicationRepository.findAll(),
    ])

    const applicationsById = new Map(
      applications.map((application) => [String(application._id), application]),
    )
    const membershipsByUserId = new Map<string, PublicMembership[]>()

    for (const membership of memberships) {
      const application = applicationsById.get(String(membership.applicationId))
      if (!application) {
        continue
      }

      const userId = String(membership.userId)
      const currentMemberships = membershipsByUserId.get(userId) ?? []
      currentMemberships.push({
        applicationId: String(application._id),
        appCode: application.appCode,
        applicationName: application.name,
        role: membership.role,
      })
      membershipsByUserId.set(userId, currentMemberships)
    }

    return users.map((user) => ({
      ...toPublicUser(user),
      memberships: membershipsByUserId.get(String(user._id)) ?? [],
    }))
  }

  async createUser(
    input: {
      name: string
      email: string
      password: string
      role: ApplicationRole
      applicationId: string
    },
    createdBy: string | undefined,
  ): Promise<UserWithMemberships> {
    if (!isObjectId(input.applicationId)) {
      throw new HttpError(400, 'Enter a valid application id.')
    }

    const application = await applicationRepository.findById(input.applicationId)
    if (!application) {
      throw new HttpError(404, 'Application was not found.')
    }

    const existingUser = await userRepository.findByEmail(input.email)
    if (existingUser) {
      throw new HttpError(
        409,
        'A user with this email already exists. Map the existing user to the application instead.',
      )
    }

    try {
      const user = await userRepository.create({
        name: input.name,
        email: input.email,
        passwordHash: await passwordHasher.hash(input.password),
        role: input.role,
        status: 'active',
      })

      await membershipRepository.create({
        userId: user._id,
        applicationId: application._id,
        role: input.role,
        createdBy,
      })

      const publicUser = toPublicUser(user)
      return {
        ...publicUser,
        memberships: [
          {
            applicationId: String(application._id),
            appCode: application.appCode,
            applicationName: application.name,
            role: input.role,
          },
        ],
      }
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new HttpError(
          409,
          'A user with this email already exists. Map the existing user to the application instead.',
        )
      }
      throw error
    }
  }
}

export const userService = new UserService()
