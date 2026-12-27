import type { Response } from 'express'
import { passwordHasher } from '../auth/password.js'
import { sessionManager } from '../auth/session.js'
import { HttpError } from '../http/errors.js'
import { toPublicUser, type PublicUser } from '../models/user.js'
import { userRepository } from '../repositories/userRepository.js'

const loginFailureMessage = 'Email or password is incorrect.'

export class AuthService {
  async isSignupOpen(): Promise<boolean> {
    return (await userRepository.count()) === 0
  }

  async signup(input: {
    name: string
    email: string
    password: string
  }): Promise<PublicUser> {
    const userCount = await userRepository.count()
    if (userCount > 0) {
      throw new HttpError(
        403,
        'Signup is closed. Ask a Super Admin to create your account.',
      )
    }

    const user = await userRepository.create({
      name: input.name,
      email: input.email,
      passwordHash: await passwordHasher.hash(input.password),
      role: 'super_admin',
      status: 'active',
    })

    return toPublicUser(user)
  }

  async login(input: { email: string; password: string }): Promise<PublicUser> {
    const user = await userRepository.findByEmail(input.email)
    const passwordIsValid =
      user !== null &&
      (await passwordHasher.matches(input.password, user.passwordHash))

    if (!user || !passwordIsValid || user.status !== 'active') {
      throw new HttpError(401, loginFailureMessage)
    }

    return toPublicUser(user)
  }

  startSession(response: Response, user: PublicUser): void {
    sessionManager.setCookie(
      response,
      sessionManager.createToken({ userId: user.id, role: user.role }),
    )
  }

  endSession(response: Response): void {
    sessionManager.clearCookie(response)
  }
}

export const authService = new AuthService()
