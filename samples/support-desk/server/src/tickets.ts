import { randomUUID } from 'node:crypto'
import type { SampleAppConfig } from './config.js'
import { CmsClient } from './cmsClient.js'
import { SampleAppError } from './errors.js'
import type { CreateTicketInput } from './ticketValidation.js'

export type SupportTicketSnapshot = {
  id: string
  subject: string
  description: string
  requesterEmail: string
  status: 'open' | 'closed'
  createdAt: string
}

export class SupportTicket {
  private status: 'open' | 'closed'

  constructor(
    readonly id: string,
    readonly subject: string,
    readonly description: string,
    readonly requesterEmail: string,
    readonly createdAt: string,
    status: 'open' | 'closed' = 'open',
  ) {
    this.status = status
  }

  get isOpen(): boolean {
    return this.status === 'open'
  }

  close(): void {
    if (this.status === 'closed') {
      throw new SampleAppError(409, 'Ticket is already closed.')
    }
    this.status = 'closed'
  }

  toSnapshot(): SupportTicketSnapshot {
    return {
      id: this.id,
      subject: this.subject,
      description: this.description,
      requesterEmail: this.requesterEmail,
      status: this.status,
      createdAt: this.createdAt,
    }
  }
}

export class TicketStore {
  private readonly tickets: SupportTicket[] = []

  list(): SupportTicketSnapshot[] {
    return this.tickets.map((ticket) => ticket.toSnapshot())
  }

  add(ticket: SupportTicket): void {
    this.tickets.unshift(ticket)
  }

  findById(ticketId: string): SupportTicket | undefined {
    return this.tickets.find((ticket) => ticket.id === ticketId)
  }

  countOpen(): number {
    return this.tickets.filter((ticket) => ticket.isOpen).length
  }
}

export class TicketService {
  constructor(
    private readonly config: SampleAppConfig,
    private readonly cmsClient: CmsClient,
    private readonly store: TicketStore,
  ) {}

  listTickets(): SupportTicketSnapshot[] {
    return this.store.list()
  }

  async createTicket(
    input: CreateTicketInput,
  ): Promise<{ ticket: SupportTicketSnapshot; eventId: string }> {
    const snapshot = await this.cmsClient.fetchConfigurations()
    const ticketLimit = this.readTicketLimit(snapshot)
    if (this.store.countOpen() >= ticketLimit) {
      throw new SampleAppError(
        409,
        `Open ticket limit of ${ticketLimit} has been reached.`,
      )
    }

    const ticket = new SupportTicket(
      `tck-${randomUUID().slice(0, 8)}`,
      input.subject,
      input.description,
      input.requesterEmail,
      new Date().toISOString(),
    )
    this.store.add(ticket)

    const eventId = `support-create-${ticket.id}`
    await this.cmsClient.submitAuditEvent({
      eventId,
      environment: this.config.environment,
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

    return { ticket: ticket.toSnapshot(), eventId }
  }

  async closeTicket(
    ticketId: string,
  ): Promise<{ ticket: SupportTicketSnapshot; eventId: string }> {
    const ticket = this.store.findById(ticketId)
    if (!ticket) {
      throw new SampleAppError(404, 'Ticket was not found.')
    }

    ticket.close()
    const eventId = `support-close-${ticket.id}`
    await this.cmsClient.submitAuditEvent({
      eventId,
      environment: this.config.environment,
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

    return { ticket: ticket.toSnapshot(), eventId }
  }

  private readTicketLimit(
    snapshot: Awaited<ReturnType<CmsClient['fetchConfigurations']>>,
  ): number {
    const value = this.cmsClient.readConfigurationValue(snapshot, 'TICKET_LIMIT')
    if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
      return value
    }
    return 5
  }
}
