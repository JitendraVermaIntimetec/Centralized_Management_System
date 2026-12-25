import type { NextFunction, Request, Response } from 'express'
import { hashApiSecret, readBearerSecret } from '../auth/apiSecret.js'
import { HttpError } from '../http/errors.js'
import {
  ApiCredential,
  type CredentialScope,
} from '../models/apiCredential.js'
import { Application } from '../models/application.js'

export type AuthenticatedCredential = {
  id: string
  applicationId: string
  environmentIds: string[]
  scopes: CredentialScope[]
}

declare global {
  namespace Express {
    interface Request {
      applicationCredential?: AuthenticatedCredential
    }
  }
}

const invalidCredentialMessage = 'Application credential is invalid.'

export async function requireApplicationCredential(
  request: Request,
  _response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const secret = readBearerSecret(request.headers.authorization)
    if (!secret) {
      throw new HttpError(401, invalidCredentialMessage)
    }

    const credential = await ApiCredential.findOne({
      keyHash: hashApiSecret(secret),
    })
    if (!credential || credentialIsUnusable(credential.revokedAt, credential.expiresAt)) {
      throw new HttpError(401, invalidCredentialMessage)
    }

    const application = await Application.findById(credential.applicationId)
    if (!application || application.status !== 'active') {
      throw new HttpError(401, invalidCredentialMessage)
    }

    request.applicationCredential = {
      id: String(credential._id),
      applicationId: String(credential.applicationId),
      environmentIds: credential.environmentIds.map((environmentId) =>
        String(environmentId),
      ),
      scopes: credential.scopes,
    }
    next()
  } catch (error) {
    next(error)
  }
}

function credentialIsUnusable(
  revokedAt: Date | null,
  expiresAt: Date | null,
): boolean {
  if (revokedAt) {
    return true
  }

  return expiresAt !== null && expiresAt.getTime() <= Date.now()
}
