import { HttpError } from './errors.js'
import type { PublicUser } from '../models/user.js'

export function requireUser(user: PublicUser | undefined): PublicUser {
  if (!user) {
    throw new HttpError(401, 'Sign in to continue.')
  }

  return user
}
