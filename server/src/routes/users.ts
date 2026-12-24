import { Router } from 'express'
import { z } from 'zod'
import { hashPassword } from '../auth/password.js'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError, isObjectId } from '../http/objectId.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js'
import { Application } from '../models/application.js'
import { Membership, type PublicMembership } from '../models/membership.js'
import {
  applicationRoles,
  toPublicUser,
  User,
  type PublicUser,
} from '../models/user.js'

const minimumPasswordLength = 8

const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.'),
  email: z.string().trim().email('Enter a valid email address.'),
  password: z
    .string()
    .min(minimumPasswordLength, 'Password must be at least 8 characters.'),
  role: z.enum(applicationRoles, 'Select a valid application role.'),
  applicationId: z.string().trim().min(1, 'Application id is required.'),
})

type UserWithMemberships = PublicUser & {
  memberships: PublicMembership[]
}

export const usersRouter = Router()

usersRouter.use(requireDatabase, requireAuth, requireSuperAdmin)

usersRouter.get('/', async (_request, response, next) => {
  try {
    const users = await listUsersWithMemberships()
    response.json({ users })
  } catch (error) {
    next(error)
  }
})

usersRouter.post('/', async (request, response, next) => {
  try {
    const input = createUserSchema.parse(request.body)
    if (!isObjectId(input.applicationId)) {
      throw new HttpError(400, 'Enter a valid application id.')
    }

    const application = await Application.findById(input.applicationId)
    if (!application) {
      throw new HttpError(404, 'Application was not found.')
    }

    const existingUser = await User.findOne({
      email: input.email.toLowerCase(),
    })
    if (existingUser) {
      throw new HttpError(
        409,
        'A user with this email already exists. Map the existing user to the application instead.',
      )
    }

    const user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: input.role,
      status: 'active',
    })

    await Membership.create({
      userId: user._id,
      applicationId: application._id,
      role: input.role,
      createdBy: request.user?.id,
    })

    const publicUser = toPublicUser(user)
    response.status(201).json({
      user: {
        ...publicUser,
        memberships: [
          {
            applicationId: String(application._id),
            appCode: application.appCode,
            applicationName: application.name,
            role: input.role,
          },
        ],
      },
    })
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      next(
        new HttpError(
          409,
          'A user with this email already exists. Map the existing user to the application instead.',
        ),
      )
      return
    }
    next(error)
  }
})

async function listUsersWithMemberships(): Promise<UserWithMemberships[]> {
  const [users, memberships, applications] = await Promise.all([
    User.find().sort({ name: 1 }),
    Membership.find(),
    Application.find(),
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
