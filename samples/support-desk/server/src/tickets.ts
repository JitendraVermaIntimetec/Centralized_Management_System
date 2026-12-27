import { randomUUID } from 'node:crypto'
import type { SampleAppConfig } from './config.js'
import {
  fetchCmsConfigurations,
  readConfigurationValue,
  submitCmsAuditEvent,
} from './cmsClient.js'
import { SampleAppError } from './errors.js'

export type SupportTicket = {
  id: string
  subject: string
  description: string
  requesterEmail: string
  status: 'open' | 'closed'
  createdAt: string
}

const tickets: SupportTicket[] = []

export function listSupportTickets(): SupportTicket[] {
  return [...tickets]
}

export async function createSupportTicket(
  config: SampleAppConfig,
  input: { subject: string; description: string; requesterEmail: string },
): Promise<{ ticket: SupportTicket; eventId: string }> {
  const snapshot = await fetchCmsConfigurations(config)
  const ticketLimit = readTicketLimit(snapshot)
  const openTicketCount = tickets.filter((ticket) => ticket.status === 'open').length

  if (openTicketCount >= ticketLimit) {
    throw new SampleAppError(
      409,
      `Open ticket limit of ${ticketLimit} has been reached.`,
    )
  }

  const ticket: SupportTicket = {
    id: `tck-${randomUUID().slice(0, 8)}`,
    subject: input.subject,
    description: input.description,
    requesterEmail: input.requesterEmail,
    status: 'open',
    createdAt: new Date().toISOString(),
  }
  tickets.unshift(ticket)

  const eventId = `support-create-${ticket.id}`
  await submitCmsAuditEvent(config, {
    eventId,
    environment: config.environment,
    eventTime: ticket.createdAt,
    actor: { id: 'desk-agent-1', type: 'USER' },
    action: 'CREATE',
    category: 'DATA_CHANGE',
    entity: { type: 'TICKET', id: ticket.id },
    summary: `Created support ticket ${ticket.subject}`,
    changes: {
      status: { after: 'open' },
      subject: { after: ticket.subject },
      description: { after: ticket.description },
    },
    context: { requestId: eventId },
  })

  return { ticket, eventId }
}

export async function closeSupportTicket(
  config: SampleAppConfig,
  ticketId: string,
): Promise<{ ticket: SupportTicket; eventId: string }> {
  const ticket = tickets.find((candidate) => candidate.id === ticketId)
  if (!ticket) {
    throw new SampleAppError(404, 'Ticket was not found.')
  }
  if (ticket.status === 'closed') {
    throw new SampleAppError(409, 'Ticket is already closed.')
  }

  ticket.status = 'closed'
  const eventId = `support-close-${ticket.id}`
  await submitCmsAuditEvent(config, {
    eventId,
    environment: config.environment,
    eventTime: new Date().toISOString(),
    actor: { id: 'desk-agent-1', type: 'USER' },
    action: 'UPDATE',
    category: 'DATA_CHANGE',
    entity: { type: 'TICKET', id: ticket.id },
    summary: `Closed support ticket ${ticket.subject}`,
    changes: {
      status: { before: 'open', after: 'closed' },
    },
    context: { requestId: eventId },
  })

  return { ticket, eventId }
}

function readTicketLimit(snapshot: Awaited<ReturnType<typeof fetchCmsConfigurations>>): number {
  const value = readConfigurationValue(snapshot, 'TICKET_LIMIT')
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value
  }
  return 5
}
