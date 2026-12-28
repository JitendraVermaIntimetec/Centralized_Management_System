import type { MailMessage } from './mailMessage.js'
import type { MailTransport } from './mailTransport.js'

export class ConsoleMailTransport implements MailTransport {
  async send(message: MailMessage): Promise<void> {
    console.log(`Mail to ${message.to}: ${message.subject}`)
    console.log(message.text)
  }
}
