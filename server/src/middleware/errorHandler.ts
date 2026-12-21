import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import { errorBody, HttpError } from '../http/errors.js'

export function errorHandler(
  error: unknown,
  _request: Request,
  response: Response,
  _next: NextFunction,
): void {
  if (error instanceof HttpError) {
    response.status(error.statusCode).json(errorBody(error.message))
    return
  }

  if (error instanceof ZodError) {
    const message = error.issues[0]?.message ?? 'Request is invalid.'
    response.status(400).json(errorBody(message))
    return
  }

  console.error(error)
  response.status(500).json(errorBody('Unexpected server error.'))
}
