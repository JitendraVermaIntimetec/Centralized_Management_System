import nodemailer from 'nodemailer'
import { env } from '../config/env.js'
import type { MailMessage } from './mailMessage.js'
import type { MailTransport } from './mailTransport.js'

export class SmtpMailTransport implements MailTransport {
  private readonly transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth:
      env.smtpUser.length > 0
        ? { user: env.smtpUser, pass: env.smtpPass }
        : undefined,
  })

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: env.mailFrom,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    })
  }
}
