import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { hashPassword, passwordMatches } from '../auth/password.js'
import {
  clearSessionCookie,
  createSessionToken,
  setSessionCookie,
} from '../auth/session.js'
import { HttpError } from '../http/errors.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { toPublicUser, User } from '../models/user.js'

const loginFailureMessage = 'Email or password is incorrect.'
const minimumPasswordLength = 8

const signupSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.'),
  email: z.string().trim().email('Enter a valid email address.'),
  password: z
    .string()
    .min(minimumPasswordLength, 'Password must be at least 8 characters.'),
})

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
})

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts. Try again later.' } },
})

export const authRouter = Router()

authRouter.use(authRateLimit)

authRouter.get('/signup-status', requireDatabase, async (_request, response, next) => {
  try {
    const userCount = await User.countDocuments()
    response.json({ signupOpen: userCount === 0 })
  } catch (error) {
    next(error)
  }
})

authRouter.post('/signup', requireDatabase, async (request, response, next) => {
  try {
    const input = signupSchema.parse(request.body)
    const userCount = await User.countDocuments()
    if (userCount > 0) {
      throw new HttpError(
        403,
        'Signup is closed. Ask a Super Admin to create your account.',
      )
    }

    const user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: 'super_admin',
      status: 'active',
    })

    const publicUser = toPublicUser(user)
    setSessionCookie(
      response,
      createSessionToken({ userId: publicUser.id, role: publicUser.role }),
    )
    response.status(201).json({ user: publicUser })
  } catch (error) {
    next(error)
  }
})

authRouter.post('/login', requireDatabase, async (request, response, next) => {
  try {
    const input = loginSchema.parse(request.body)
    const user = await User.findOne({ email: input.email.toLowerCase() })
    const passwordIsValid =
      user !== null && (await passwordMatches(input.password, user.passwordHash))

    if (!user || !passwordIsValid || user.status !== 'active') {
      throw new HttpError(401, loginFailureMessage)
    }

    const publicUser = toPublicUser(user)
    setSessionCookie(
      response,
      createSessionToken({ userId: publicUser.id, role: publicUser.role }),
    )
    response.json({ user: publicUser })
  } catch (error) {
    next(error)
  }
})

authRouter.get('/me', requireDatabase, requireAuth, (request, response) => {
  response.json({ user: request.user })
})

authRouter.post('/logout', (_request, response) => {
  clearSessionCookie(response)
  response.status(204).send()
})
