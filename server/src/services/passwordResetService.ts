import { passwordHasher } from '../auth/password.js'
import { passwordResetTokenIssuer } from '../auth/passwordResetToken.js'
import { env } from '../config/env.js'
import { HttpError } from '../http/errors.js'
import { mailService, type MailService } from '../mail/mailService.js'
import { passwordResetTokenRepository } from '../repositories/passwordResetTokenRepository.js'
import { userRepository } from '../repositories/userRepository.js'
import { auditRecorder } from './auditRecorder.js'

export const passwordResetRequestMessage =
  'If that email is registered, a reset link has been sent.'

const invalidResetLinkMessage = 'This reset link is invalid or has expired.'

export class PasswordResetService {
  constructor(private readonly mail: MailService = mailService) {}

  // Runs in the background so response time does not reveal whether the email exists.
  startResetRequest(email: string): void {
    this.requestReset(email).catch((error: unknown) => {
      console.error('Unable to send password reset email.')
      console.error(error)
    })
  }

  async requestReset(email: string): Promise<void> {
    const user = await userRepository.findByEmail(email)
    if (!user || user.status !== 'active') {
      return
    }

    const issuedAt = new Date()
    const claimedUser = await userRepository.claimPasswordResetRequest(
      user._id,
      issuedAt,
      new Date(issuedAt.getTime() - env.passwordResetCooldownMs),
    )
    if (!claimedUser) {
      return
    }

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

    await this.mail.sendPasswordReset({
      to: user.email,
      name: user.name,
      resetUrl: this.resetUrl(rawToken),
    })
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

    await userRepository.replacePasswordAndRevokeSessions(
      String(user._id),
      await passwordHasher.hash(input.password),
    )
    await passwordResetTokenRepository.invalidateUnusedForUser(
      user._id,
      consumedAt,
    )
    await auditRecorder.recordCmsActionForUserApplications(String(user._id), {
      action: 'PASSWORD_RESET',
      category: 'AUTHENTICATION',
      entityType: 'USER',
      entityId: String(user._id),
      summary: 'Completed a password reset',
    })
  }

  private resetUrl(rawToken: string): string {
    const resetUrl = new URL('/reset-password', env.clientOrigin)
    resetUrl.searchParams.set('token', rawToken)
    return resetUrl.toString()
  }
}

export const passwordResetService = new PasswordResetService()
