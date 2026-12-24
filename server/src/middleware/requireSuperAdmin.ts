import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../http/errors.js'

export function requireSuperAdmin(
  request: Request,
  _response: Response,
  next: NextFunction,
): void {
  if (request.user?.role !== 'super_admin') {
    next(new HttpError(403, 'Only a Super Admin can do this.'))
    return
  }

  next()
}
