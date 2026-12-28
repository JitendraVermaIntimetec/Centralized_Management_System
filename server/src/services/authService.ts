import type { Response } from 'express'
import { passwordHasher } from '../auth/password.js'
import { sessionManager } from '../auth/session.js'
import { HttpError } from '../http/errors.js'
import { toPublicUser, type PublicUser, type UserDocument } from '../models/user.js'
import { userRepository } from '../repositories/userRepository.js'

const loginFailureMessage = 'Email or password is incorrect.'

type SignupInput = {
  name: string
  email: string
  password: string
}

type LoginInput = {
  email: string
  password: string
}

export class AuthService {
  async isSignupOpen(): Promise<boolean> {
    return (await userRepository.count()) === 0
  }

  async signup(response: Response, input: SignupInput): Promise<PublicUser> {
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

    return this.startSession(response, user)
  }

  async login(response: Response, input: LoginInput): Promise<PublicUser> {
    const user = await userRepository.findByEmail(input.email)
    const passwordIsValid =
      user !== null &&
      (await passwordHasher.matches(input.password, user.passwordHash))

    if (!user || !passwordIsValid || user.status !== 'active') {
      throw new HttpError(401, loginFailureMessage)
    }

    return this.startSession(response, user)
  }

  endSession(response: Response): void {
    sessionManager.clearCookie(response)
  }

  private startSession(response: Response, user: UserDocument): PublicUser {
    sessionManager.setCookie(
      response,
      sessionManager.createToken({
        userId: String(user._id),
        role: user.role,
        sessionVersion: user.sessionVersion ?? 0,
      }),
    )
    return toPublicUser(user)
  }
}

export const authService = new AuthService()
