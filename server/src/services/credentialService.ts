import { apiSecretService } from '../auth/apiSecret.js'
import { findApplicationOrThrow } from '../http/applicationLookup.js'
import { HttpError } from '../http/errors.js'
import { isObjectId } from '../http/objectId.js'
import {
  credentialScopes,
  toPublicApiCredential,
  type ApiCredentialDocument,
  type PublicApiCredential,
} from '../models/apiCredential.js'
import { apiCredentialRepository } from '../repositories/apiCredentialRepository.js'
import { environmentRepository } from '../repositories/environmentRepository.js'

export class CredentialService {
  async listForApplication(
    applicationId: string,
  ): Promise<PublicApiCredential[]> {
    const application = await findApplicationOrThrow(applicationId)
    const credentials = await apiCredentialRepository.findByApplication(
      application._id,
    )
    const environments = await environmentRepository.findUnsortedByApplication(
      application._id,
    )

    return credentials.map((credential) =>
      toPublicApiCredential(
        credential,
        this.environmentNamesFor(credential.environmentIds, environments),
      ),
    )
  }

  async issue(
    applicationId: string,
    input: { environmentIds: string[]; expiresAt?: string },
  ): Promise<{ credential: PublicApiCredential; secret: string }> {
    const application = await findApplicationOrThrow(applicationId)
    const environments = await this.loadApplicationEnvironments(
      String(application._id),
      input.environmentIds,
    )
    const expiresAt = this.parseExpiry(input.expiresAt)
    const secret = apiSecretService.create()
    const credential = await apiCredentialRepository.create({
      applicationId: application._id,
      environmentIds: environments.map((environment) => environment._id),
      keyHash: apiSecretService.hash(secret),
      scopes: [...credentialScopes],
      expiresAt,
      revokedAt: null,
    })

    return {
      credential: await this.presentCredential(credential),
      secret,
    }
  }

  async rotate(
    applicationId: string,
    credentialId: string,
  ): Promise<{ credential: PublicApiCredential; secret: string }> {
    const application = await findApplicationOrThrow(applicationId)
    const credential = await this.findCredentialOrThrow(
      String(application._id),
      credentialId,
    )
    if (credential.revokedAt) {
      throw new HttpError(409, 'A revoked credential cannot be rotated.')
    }
    if (this.credentialIsExpired(credential.expiresAt)) {
      throw new HttpError(409, 'An expired credential cannot be rotated.')
    }

    const secret = apiSecretService.create()
    credential.keyHash = apiSecretService.hash(secret)
    await credential.save()

    return {
      credential: await this.presentCredential(credential),
      secret,
    }
  }

  async revoke(
    applicationId: string,
    credentialId: string,
  ): Promise<PublicApiCredential> {
    const application = await findApplicationOrThrow(applicationId)
    const credential = await this.findCredentialOrThrow(
      String(application._id),
      credentialId,
    )
    if (!credential.revokedAt) {
      credential.revokedAt = new Date()
      await credential.save()
    }

    return this.presentCredential(credential)
  }

  private async presentCredential(credential: ApiCredentialDocument) {
    const environments = await environmentRepository.findUnsortedByApplication(
      credential.applicationId,
    )

    return toPublicApiCredential(
      credential,
      this.environmentNamesFor(credential.environmentIds, environments),
    )
  }

  private async loadApplicationEnvironments(
    applicationId: string,
    environmentIds: string[],
  ) {
    const uniqueEnvironmentIds = [...new Set(environmentIds)]
    if (uniqueEnvironmentIds.some((environmentId) => !isObjectId(environmentId))) {
      throw new HttpError(400, 'Enter a valid environment id.')
    }

    const environments = await environmentRepository.findByIdsForApplication(
      applicationId,
      uniqueEnvironmentIds,
    )
    if (environments.length !== uniqueEnvironmentIds.length) {
      throw new HttpError(
        400,
        'Each selected environment must belong to this application.',
      )
    }

    return environments
  }

  private async findCredentialOrThrow(
    applicationId: string,
    credentialId: string,
  ) {
    if (!isObjectId(credentialId)) {
      throw new HttpError(400, 'Enter a valid credential id.')
    }

    const credential = await apiCredentialRepository.findOneForApplication(
      applicationId,
      credentialId,
    )
    if (!credential) {
      throw new HttpError(404, 'Credential was not found.')
    }

    return credential
  }

  private parseExpiry(expiresAt: string | undefined): Date | null {
    if (!expiresAt) {
      return null
    }

    const expiry = new Date(expiresAt)
    if (expiry.getTime() <= Date.now()) {
      throw new HttpError(400, 'Expiry must be in the future.')
    }

    return expiry
  }

  private credentialIsExpired(expiresAt: Date | null): boolean {
    return expiresAt !== null && expiresAt.getTime() <= Date.now()
  }

  private environmentNamesFor(
    environmentIds: { toString(): string }[],
    environments: Array<{ _id: { toString(): string }; name: string }>,
  ): string[] {
    const namesById = new Map(
      environments.map((environment) => [
        String(environment._id),
        environment.name,
      ]),
    )

    return environmentIds
      .map((environmentId) => namesById.get(String(environmentId)))
      .filter((name): name is string => typeof name === 'string')
  }
}

export const credentialService = new CredentialService()
