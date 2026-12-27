import { Router } from 'express'
import { z } from 'zod'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js'
import { applicationRoles } from '../models/user.js'
import { userService } from '../services/userService.js'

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

export const usersRouter = Router()

usersRouter.use(requireDatabase, requireAuth, requireSuperAdmin)

usersRouter.get('/', async (_request, response, next) => {
  try {
    const users = await userService.listUsersWithMemberships()
    response.json({ users })
  } catch (error) {
    next(error)
  }
})

usersRouter.post('/', async (request, response, next) => {
  try {
    const user = await userService.createUser(
      createUserSchema.parse(request.body),
      request.user?.id,
    )
    response.status(201).json({ user })
  } catch (error) {
    next(error)
  }
})
