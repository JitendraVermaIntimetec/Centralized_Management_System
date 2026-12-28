import type { NextFunction, Request, Response } from 'express'
import { env } from '../config/env.js'
import { HttpError } from '../http/errors.js'
import { sessionManager } from '../auth/session.js'
import { toPublicUser, type PublicUser } from '../models/user.js'
import { userRepository } from '../repositories/userRepository.js'

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser
    }
  }
}

export async function requireAuth(
  request: Request,
  _response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = request.cookies?.[env.sessionCookieName]
    if (typeof token !== 'string' || token.length === 0) {
      throw new HttpError(401, 'Sign in to continue.')
    }

    const claims = sessionManager.readClaims(token)
    if (!claims) {
      throw new HttpError(401, 'Sign in to continue.')
    }

    const user = await userRepository.findById(claims.userId)
    if (
      !user ||
      user.status !== 'active' ||
      (user.sessionVersion ?? 0) !== claims.sessionVersion
    ) {
      throw new HttpError(401, 'Sign in to continue.')
    }

    request.user = toPublicUser(user)
    next()
  } catch (error) {
    next(error)
  }
}
