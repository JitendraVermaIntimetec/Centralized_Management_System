import mongoose from 'mongoose'

export const credentialScopes = ['configurations:read', 'audit:write'] as const
export type CredentialScope = (typeof credentialScopes)[number]

export type PublicApiCredential = {
  id: string
  applicationId: string
  environmentIds: string[]
  environmentNames: string[]
  scopes: CredentialScope[]
  expiresAt: string | null
  revokedAt: string | null
  createdAt: string
}

export type ApiCredentialDocument = mongoose.Document & {
  applicationId: mongoose.Types.ObjectId
  environmentIds: mongoose.Types.ObjectId[]
  keyHash: string
  scopes: CredentialScope[]
  expiresAt: Date | null
  revokedAt: Date | null
  createdAt: Date
}

const apiCredentialSchema = new mongoose.Schema<ApiCredentialDocument>(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    environmentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Environment',
        required: true,
      },
    ],
    keyHash: { type: String, required: true, unique: true },
    scopes: {
      type: [String],
      enum: credentialScopes,
      required: true,
    },
    expiresAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

apiCredentialSchema.index({ applicationId: 1 })

export const ApiCredential = mongoose.model<ApiCredentialDocument>(
  'ApiCredential',
  apiCredentialSchema,
)

export function toPublicApiCredential(
  credential: ApiCredentialDocument,
  environmentNames: string[],
): PublicApiCredential {
  return {
    id: String(credential._id),
    applicationId: String(credential.applicationId),
    environmentIds: credential.environmentIds.map((environmentId) =>
      String(environmentId),
    ),
    environmentNames,
    scopes: credential.scopes,
    expiresAt: credential.expiresAt?.toISOString() ?? null,
    revokedAt: credential.revokedAt?.toISOString() ?? null,
    createdAt: credential.createdAt.toISOString(),
  }
}
