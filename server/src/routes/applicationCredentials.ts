import { Router } from 'express'
import { z } from 'zod'
import { createApiSecret, hashApiSecret } from '../auth/apiSecret.js'
import {
  findApplicationOrThrow,
  readRouteParam,
} from '../http/applicationLookup.js'
import { HttpError } from '../http/errors.js'
import { isObjectId } from '../http/objectId.js'
import {
  ApiCredential,
  credentialScopes,
  toPublicApiCredential,
  type ApiCredentialDocument,
} from '../models/apiCredential.js'
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js'
import { Environment } from '../models/environment.js'

const issueCredentialSchema = z.object({
  environmentIds: z
    .array(z.string().trim().min(1, 'Select at least one environment.'))
    .min(1, 'Select at least one environment.'),
  expiresAt: z.string().datetime('Enter a valid expiry time.').optional(),
})

export const applicationCredentialsRouter = Router({ mergeParams: true })

applicationCredentialsRouter.use(requireSuperAdmin)

applicationCredentialsRouter.get('/', async (request, response, next) => {
  try {
    const application = await findApplicationOrThrow(
      readRouteParam(request.params, 'applicationId', 'application id'),
    )
    const credentials = await ApiCredential.find({
      applicationId: application._id,
    }).sort({ createdAt: -1 })
    const environments = await Environment.find({
      applicationId: application._id,
    })

    response.json({
      credentials: credentials.map((credential) =>
        toPublicApiCredential(
          credential,
          environmentNamesFor(credential.environmentIds, environments),
        ),
      ),
    })
  } catch (error) {
    next(error)
  }
})

applicationCredentialsRouter.post('/', async (request, response, next) => {
  try {
    const application = await findApplicationOrThrow(
      readRouteParam(request.params, 'applicationId', 'application id'),
    )
    const input = issueCredentialSchema.parse(request.body)
    const environments = await loadApplicationEnvironments(
      String(application._id),
      input.environmentIds,
    )
    const expiresAt = parseExpiry(input.expiresAt)
    const secret = createApiSecret()
    const credential = await ApiCredential.create({
      applicationId: application._id,
      environmentIds: environments.map((environment) => environment._id),
      keyHash: hashApiSecret(secret),
      scopes: [...credentialScopes],
      expiresAt,
      revokedAt: null,
    })

    response.status(201).json({
      credential: await presentCredential(credential),
      secret,
    })
  } catch (error) {
    next(error)
  }
})

applicationCredentialsRouter.post(
  '/:credentialId/rotate',
  async (request, response, next) => {
    try {
      const application = await findApplicationOrThrow(
        readRouteParam(request.params, 'applicationId', 'application id'),
      )
      const credential = await findCredentialOrThrow(
        String(application._id),
        readRouteParam(request.params, 'credentialId', 'credential id'),
      )
      if (credential.revokedAt) {
        throw new HttpError(409, 'A revoked credential cannot be rotated.')
      }
      if (credentialIsExpired(credential.expiresAt)) {
        throw new HttpError(409, 'An expired credential cannot be rotated.')
      }

      const secret = createApiSecret()
      credential.keyHash = hashApiSecret(secret)
      await credential.save()

      response.json({
        credential: await presentCredential(credential),
        secret,
      })
    } catch (error) {
      next(error)
    }
  },
)

applicationCredentialsRouter.post(
  '/:credentialId/revoke',
  async (request, response, next) => {
    try {
      const application = await findApplicationOrThrow(
        readRouteParam(request.params, 'applicationId', 'application id'),
      )
      const credential = await findCredentialOrThrow(
        String(application._id),
        readRouteParam(request.params, 'credentialId', 'credential id'),
      )
      if (!credential.revokedAt) {
        credential.revokedAt = new Date()
        await credential.save()
      }

      response.json({
        credential: await presentCredential(credential),
      })
    } catch (error) {
      next(error)
    }
  },
)

async function presentCredential(credential: ApiCredentialDocument) {
  const environments = await Environment.find({
    applicationId: credential.applicationId,
  })

  return toPublicApiCredential(
    credential,
    environmentNamesFor(credential.environmentIds, environments),
  )
}

async function loadApplicationEnvironments(
  applicationId: string,
  environmentIds: string[],
) {
  const uniqueEnvironmentIds = [...new Set(environmentIds)]
  if (uniqueEnvironmentIds.some((environmentId) => !isObjectId(environmentId))) {
    throw new HttpError(400, 'Enter a valid environment id.')
  }

  const environments = await Environment.find({
    _id: { $in: uniqueEnvironmentIds },
    applicationId,
  })
  if (environments.length !== uniqueEnvironmentIds.length) {
    throw new HttpError(
      400,
      'Each selected environment must belong to this application.',
    )
  }

  return environments
}

async function findCredentialOrThrow(
  applicationId: string,
  credentialId: string,
) {
  if (!isObjectId(credentialId)) {
    throw new HttpError(400, 'Enter a valid credential id.')
  }

  const credential = await ApiCredential.findOne({
    _id: credentialId,
    applicationId,
  })
  if (!credential) {
    throw new HttpError(404, 'Credential was not found.')
  }

  return credential
}

function parseExpiry(expiresAt: string | undefined): Date | null {
  if (!expiresAt) {
    return null
  }

  const expiry = new Date(expiresAt)
  if (expiry.getTime() <= Date.now()) {
    throw new HttpError(400, 'Expiry must be in the future.')
  }

  return expiry
}

function credentialIsExpired(expiresAt: Date | null): boolean {
  return expiresAt !== null && expiresAt.getTime() <= Date.now()
}

function environmentNamesFor(
  environmentIds: { toString(): string }[],
  environments: Array<{ _id: { toString(): string }; name: string }>,
): string[] {
  const namesById = new Map(
    environments.map((environment) => [String(environment._id), environment.name]),
  )

  return environmentIds
    .map((environmentId) => namesById.get(String(environmentId)))
    .filter((name): name is string => typeof name === 'string')
}
