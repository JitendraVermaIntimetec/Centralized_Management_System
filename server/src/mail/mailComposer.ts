import type { MailMessage } from './mailMessage.js'

export class MailComposer {
  passwordReset(input: {
    name: string
    resetUrl: string
    expiresInMinutes: number
  }): Omit<MailMessage, 'to'> {
    return {
      subject: 'Reset your CMS password',
      text: [
        `Hello ${input.name},`,
        '',
        'Use this link to reset your CMS password:',
        input.resetUrl,
        '',
        `This link expires in ${input.expiresInMinutes} minutes.`,
        'If you did not request a reset, you can ignore this email.',
      ].join('\n'),
    }
  }
}

export const mailComposer = new MailComposer()
