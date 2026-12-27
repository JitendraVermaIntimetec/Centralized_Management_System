import type { NextFunction, Request, Response } from 'express'
import { readRouteParam } from '../http/applicationLookup.js'
import { HttpError } from '../http/errors.js'
import { requireUser } from '../http/requireUser.js'
import {
  applicationAccessService,
  type ApplicationAccess,
} from '../services/applicationAccess.js'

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
      request.applicationAccess = await applicationAccessService.loadApplicationAccess(
        requireUser(request.user),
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
