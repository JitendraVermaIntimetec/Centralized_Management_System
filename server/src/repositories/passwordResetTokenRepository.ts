import { PasswordResetToken } from '../models/passwordResetToken.js'
import type { DocumentId } from './ids.js'

export class PasswordResetTokenRepository {
  create(input: {
    userId: DocumentId
    tokenHash: string
    expiresAt: Date
  }) {
    return PasswordResetToken.create({
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      usedAt: null,
    })
  }

  consumeValidToken(tokenHash: string, usedAt: Date) {
    return PasswordResetToken.findOneAndUpdate(
      {
        tokenHash,
        usedAt: null,
        expiresAt: { $gt: usedAt },
      },
      { usedAt },
      { returnDocument: 'after' },
    )
  }

  invalidateUnusedForUser(userId: DocumentId, usedAt: Date) {
    return PasswordResetToken.updateMany(
      { userId, usedAt: null },
      { usedAt },
    )
  }

  findByTokenHash(tokenHash: string) {
    return PasswordResetToken.findOne({ tokenHash })
  }
}

export const passwordResetTokenRepository = new PasswordResetTokenRepository()
