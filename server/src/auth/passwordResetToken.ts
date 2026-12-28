import { createHash, randomBytes } from 'node:crypto'

const tokenByteLength = 32

export class PasswordResetTokenIssuer {
  create(): string {
    return randomBytes(tokenByteLength).toString('base64url')
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex')
  }
}

export const passwordResetTokenIssuer = new PasswordResetTokenIssuer()
