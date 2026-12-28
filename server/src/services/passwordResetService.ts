import { passwordHasher } from '../auth/password.js'
import { passwordResetTokenIssuer } from '../auth/passwordResetToken.js'
import { env } from '../config/env.js'
import { HttpError } from '../http/errors.js'
import { mailService, type MailService } from '../mail/mailService.js'
import { passwordResetTokenRepository } from '../repositories/passwordResetTokenRepository.js'
import { userRepository } from '../repositories/userRepository.js'

export const passwordResetRequestMessage =
  'If that email is registered, a reset link has been sent.'

const invalidResetLinkMessage = 'This reset link is invalid or has expired.'

export class PasswordResetService {
  constructor(private readonly mail: MailService = mailService) {}

  async requestReset(email: string): Promise<void> {
    const user = await userRepository.findByEmail(email)
    if (!user || user.status !== 'active') {
      return
    }

    const issuedAt = new Date()
    await passwordResetTokenRepository.invalidateUnusedForUser(
      user._id,
      issuedAt,
    )

    const rawToken = passwordResetTokenIssuer.create()
    await passwordResetTokenRepository.create({
      userId: user._id,
      tokenHash: passwordResetTokenIssuer.hash(rawToken),
      expiresAt: new Date(issuedAt.getTime() + env.passwordResetTokenTtlMs),
    })

    try {
      await this.mail.sendPasswordReset({
        to: user.email,
        name: user.name,
        resetUrl: this.resetUrl(rawToken),
      })
    } catch (error) {
      console.error('Unable to send password reset email.')
      console.error(error)
    }
  }

  async resetPassword(input: { token: string; password: string }): Promise<void> {
    const consumedAt = new Date()
    const resetToken = await passwordResetTokenRepository.consumeValidToken(
      passwordResetTokenIssuer.hash(input.token),
      consumedAt,
    )
    if (!resetToken) {
      throw new HttpError(400, invalidResetLinkMessage)
    }

    const user = await userRepository.findById(String(resetToken.userId))
    if (!user || user.status !== 'active') {
      throw new HttpError(400, invalidResetLinkMessage)
    }

    await userRepository.updatePasswordHash(
      String(user._id),
      await passwordHasher.hash(input.password),
    )
    await passwordResetTokenRepository.invalidateUnusedForUser(
      user._id,
      consumedAt,
    )
  }

  private resetUrl(rawToken: string): string {
    const resetUrl = new URL('/reset-password', env.clientOrigin)
    resetUrl.searchParams.set('token', rawToken)
    return resetUrl.toString()
  }
}

export const passwordResetService = new PasswordResetService()
