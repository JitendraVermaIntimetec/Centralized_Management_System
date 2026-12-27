import {
  ApiCredential,
  type CredentialScope,
} from '../models/apiCredential.js'
import type { DocumentId } from './ids.js'

export class ApiCredentialRepository {
  findByApplication(applicationId: DocumentId) {
    return ApiCredential.find({ applicationId }).sort({ createdAt: -1 })
  }

  findByKeyHash(keyHash: string) {
    return ApiCredential.findOne({ keyHash })
  }

  findOneForApplication(applicationId: string, credentialId: string) {
    return ApiCredential.findOne({ _id: credentialId, applicationId })
  }

  create(input: {
    applicationId: DocumentId
    environmentIds: DocumentId[]
    keyHash: string
    scopes: CredentialScope[]
    expiresAt: Date | null
    revokedAt: null
  }) {
    return ApiCredential.create(input)
  }
}

export const apiCredentialRepository = new ApiCredentialRepository()
