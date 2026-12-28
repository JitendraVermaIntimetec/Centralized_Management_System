import type { ApplicationCredential } from '../../api/applications'

export type CredentialDisplayStatus = 'Revoked' | 'Expired' | 'Active'

export function credentialDisplayStatus(
  credential: ApplicationCredential,
): CredentialDisplayStatus {
  if (credential.revokedAt !== null) {
    return 'Revoked'
  }

  if (
    credential.expiresAt !== null &&
    new Date(credential.expiresAt).getTime() <= Date.now()
  ) {
    return 'Expired'
  }

  return 'Active'
}

export function formatCredentialExpiry(expiresAt: string | null): string {
  if (!expiresAt) {
    return 'None'
  }

  return new Date(expiresAt).toLocaleString()
}
