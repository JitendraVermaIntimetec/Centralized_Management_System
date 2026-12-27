export type SupportRuntime = {
  application: string
  environment: string
  scopes: string[]
  version: number
  supportEmail: string
  ticketLimit: number | null
  featureEnabled: boolean | null
  configurations: Record<string, unknown>
}

export type SupportTicket = {
  id: string
  subject: string
  description: string
  requesterEmail: string
  status: 'open' | 'closed'
  createdAt: string
}

export class SupportDeskApi {
  async fetchRuntime(): Promise<SupportRuntime> {
    return this.requestJson<SupportRuntime>('/api/runtime')
  }

  async fetchTickets(): Promise<SupportTicket[]> {
    const payload = await this.requestJson<{ tickets: SupportTicket[] }>(
      '/api/tickets',
    )
    return payload.tickets
  }

  createTicket(input: {
    subject: string
    description: string
    requesterEmail: string
  }): Promise<{ ticket: SupportTicket; eventId: string }> {
    return this.requestJson('/api/tickets', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  closeTicket(
    ticketId: string,
  ): Promise<{ ticket: SupportTicket; eventId: string }> {
    return this.requestJson(`/api/tickets/${ticketId}/close`, { method: 'POST' })
  }

  readError(error: unknown, fallback: string): string {
    return error instanceof Error && error.message ? error.message : fallback
  }

  private async requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(path, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    })
    const payload = (await response.json().catch(() => null)) as
      | T
      | { error?: { message?: string } }
      | null

    if (!response.ok) {
      const message =
        payload &&
        typeof payload === 'object' &&
        'error' in payload &&
        typeof payload.error?.message === 'string'
          ? payload.error.message
          : 'Request failed.'
      throw new Error(message)
    }

    return payload as T
  }
}

export const supportDeskApi = new SupportDeskApi()

export function fetchSupportRuntime(): Promise<SupportRuntime> {
  return supportDeskApi.fetchRuntime()
}

export function fetchSupportTickets(): Promise<SupportTicket[]> {
  return supportDeskApi.fetchTickets()
}

export function createSupportTicket(input: {
  subject: string
  description: string
  requesterEmail: string
}): Promise<{ ticket: SupportTicket; eventId: string }> {
  return supportDeskApi.createTicket(input)
}

export function closeSupportTicket(
  ticketId: string,
): Promise<{ ticket: SupportTicket; eventId: string }> {
  return supportDeskApi.closeTicket(ticketId)
}

export function readApiError(error: unknown, fallback: string): string {
  return supportDeskApi.readError(error, fallback)
}
