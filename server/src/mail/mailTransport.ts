import type { MailMessage } from './mailMessage.js'

export interface MailTransport {
  send(message: MailMessage): Promise<void>
}
