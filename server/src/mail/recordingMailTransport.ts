import type { MailMessage } from './mailMessage.js'
import type { MailTransport } from './mailTransport.js'

export class RecordingMailTransport implements MailTransport {
  readonly sentMessages: MailMessage[] = []

  async send(message: MailMessage): Promise<void> {
    this.sentMessages.push(message)
  }

  clear(): void {
    this.sentMessages.length = 0
  }
}
