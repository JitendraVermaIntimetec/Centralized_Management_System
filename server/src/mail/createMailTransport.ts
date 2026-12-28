import { env } from '../config/env.js'
import { ConsoleMailTransport } from './consoleMailTransport.js'
import type { MailTransport } from './mailTransport.js'
import { SmtpMailTransport } from './smtpMailTransport.js'

export function createMailTransport(): MailTransport {
  if (env.mailTransport === 'smtp') {
    return new SmtpMailTransport()
  }

  return new ConsoleMailTransport()
}
