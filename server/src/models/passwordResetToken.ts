import mongoose from 'mongoose'

export type PasswordResetTokenDocument = mongoose.Document & {
  userId: mongoose.Types.ObjectId
  tokenHash: string
  expiresAt: Date
  usedAt: Date | null
  createdAt: Date
}

const passwordResetTokenSchema = new mongoose.Schema<PasswordResetTokenDocument>(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

passwordResetTokenSchema.index({ userId: 1, usedAt: 1 })
passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const PasswordResetToken = mongoose.model<PasswordResetTokenDocument>(
  'PasswordResetToken',
  passwordResetTokenSchema,
)
