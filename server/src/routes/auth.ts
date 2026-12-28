import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireDatabase } from '../middleware/requireDatabase.js'
import { authService } from '../services/authService.js'
import {
  passwordResetRequestMessage,
  passwordResetService,
} from '../services/passwordResetService.js'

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

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
})

const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, 'Reset token is required.'),
  password: z
    .string()
    .min(minimumPasswordLength, 'Password must be at least 8 characters.'),
})

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts. Try again later.' } },
})

const forgotPasswordRateLimit = createPasswordResetRateLimit()
const resetPasswordRateLimit = createPasswordResetRateLimit()

export const authRouter = Router()

authRouter.use(authRateLimit)

authRouter.get('/signup-status', requireDatabase, async (_request, response, next) => {
  try {
    response.json({ signupOpen: await authService.isSignupOpen() })
  } catch (error) {
    next(error)
  }
})

authRouter.post('/signup', requireDatabase, async (request, response, next) => {
  try {
    const user = await authService.signup(
      response,
      signupSchema.parse(request.body),
    )
    response.status(201).json({ user })
  } catch (error) {
    next(error)
  }
})

authRouter.post('/login', requireDatabase, async (request, response, next) => {
  try {
    const user = await authService.login(
      response,
      loginSchema.parse(request.body),
    )
    response.json({ user })
  } catch (error) {
    next(error)
  }
})

authRouter.post(
  '/forgot-password',
  forgotPasswordRateLimit,
  requireDatabase,
  (request, response, next) => {
    try {
      const input = forgotPasswordSchema.parse(request.body)
      passwordResetService.startResetRequest(input.email)
      response.json({ message: passwordResetRequestMessage })
    } catch (error) {
      next(error)
    }
  },
)

authRouter.post(
  '/reset-password',
  resetPasswordRateLimit,
  requireDatabase,
  async (request, response, next) => {
    try {
      const input = resetPasswordSchema.parse(request.body)
      await passwordResetService.resetPassword(input)
      response.json({
        message:
          'Your password has been updated. Sign in with your new password.',
      })
    } catch (error) {
      next(error)
    }
  },
)

authRouter.get('/me', requireDatabase, requireAuth, (request, response) => {
  response.json({ user: request.user })
})

authRouter.post('/logout', (_request, response) => {
  authService.endSession(response)
  response.status(204).send()
})

function createPasswordResetRateLimit() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: 'Too many attempts. Try again later.' } },
  })
}
