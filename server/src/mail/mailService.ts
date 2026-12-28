import { env } from '../config/env.js'
import { createMailTransport } from './createMailTransport.js'
import { mailComposer, type MailComposer } from './mailComposer.js'
import type { MailTransport } from './mailTransport.js'

export class MailService {
  constructor(
    private readonly transport: MailTransport,
    private readonly composer: MailComposer,
  ) {}

  async sendPasswordReset(input: {
    to: string
    name: string
    resetUrl: string
  }): Promise<void> {
    const composed = this.composer.passwordReset({
      name: input.name,
      resetUrl: input.resetUrl,
      expiresInMinutes: Math.round(env.passwordResetTokenTtlMs / 60_000),
    })

    await this.transport.send({
      ...composed,
      to: input.to,
    })
  }
}

export const mailService = new MailService(createMailTransport(), mailComposer)
