import { createHash, randomBytes } from 'node:crypto'

const secretByteLength = 32

export class ApiSecretService {
  create(): string {
    return `cms_${randomBytes(secretByteLength).toString('base64url')}`
  }

  hash(secret: string): string {
    return createHash('sha256').update(secret).digest('hex')
  }

  readBearer(authorizationHeader: unknown): string | null {
    if (typeof authorizationHeader !== 'string') {
      return null
    }

    const [scheme, secret] = authorizationHeader.split(' ')
    if (scheme !== 'Bearer' || typeof secret !== 'string' || secret.length === 0) {
      return null
    }

    return secret
  }
}

export const apiSecretService = new ApiSecretService()

export function createApiSecret(): string {
  return apiSecretService.create()
}

export function hashApiSecret(secret: string): string {
  return apiSecretService.hash(secret)
}

export function readBearerSecret(authorizationHeader: unknown): string | null {
  return apiSecretService.readBearer(authorizationHeader)
}
