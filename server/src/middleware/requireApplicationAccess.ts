import type { NextFunction, Request, Response } from 'express'
import {
  loadApplicationAccess,
  type ApplicationAccess,
} from '../http/configurationAccess.js'
import { readRouteParam } from '../http/applicationLookup.js'
import { HttpError } from '../http/errors.js'

declare global {
  namespace Express {
    interface Request {
      applicationAccess?: ApplicationAccess
    }
  }
}

export function requireApplicationAccess(access: 'read' | 'write') {
  return async (
    request: Request,
    _response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!request.user) {
        throw new HttpError(401, 'Sign in to continue.')
      }

      request.applicationAccess = await loadApplicationAccess(
        request.user,
        readRouteParam(request.params, 'applicationId', 'application id'),
        access,
      )
      next()
    } catch (error) {
      next(error)
    }
  }
}

export function requireLoadedApplication(
  request: Request,
): ApplicationAccess {
  if (!request.applicationAccess) {
    throw new HttpError(403, 'You do not have access to this application.')
  }

  return request.applicationAccess
}
