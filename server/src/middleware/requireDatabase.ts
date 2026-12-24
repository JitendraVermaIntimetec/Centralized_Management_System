import type { NextFunction, Request, Response } from 'express'
import { databaseStatus } from '../config/database.js'
import { HttpError } from '../http/errors.js'

export function requireDatabase(
  _request: Request,
  _response: Response,
  next: NextFunction,
): void {
  if (databaseStatus() !== 'connected') {
    next(new HttpError(503, 'Database is unavailable.'))
    return
  }
  next()
}
