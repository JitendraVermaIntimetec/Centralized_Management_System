import { createHash, randomBytes } from 'node:crypto'

const secretByteLength = 32

export function createApiSecret(): string {
  return `cms_${randomBytes(secretByteLength).toString('base64url')}`
}

export function hashApiSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex')
}

export function readBearerSecret(authorizationHeader: unknown): string | null {
  if (typeof authorizationHeader !== 'string') {
    return null
  }

  const [scheme, secret] = authorizationHeader.split(' ')
  if (scheme !== 'Bearer' || typeof secret !== 'string' || secret.length === 0) {
    return null
  }

  return secret
}
