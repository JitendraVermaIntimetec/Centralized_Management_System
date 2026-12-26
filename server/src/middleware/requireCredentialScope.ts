import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../http/errors.js'
import type { CredentialScope } from '../models/apiCredential.js'

export function requireCredentialScope(scope: CredentialScope) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    if (!request.applicationCredential?.scopes.includes(scope)) {
      next(new HttpError(403, 'This credential does not have the required scope.'))
      return
    }

    next()
  }
}
