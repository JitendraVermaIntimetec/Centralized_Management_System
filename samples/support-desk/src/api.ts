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

export async function fetchSupportRuntime(): Promise<SupportRuntime> {
  return requestJson<SupportRuntime>('/api/runtime')
}

export async function fetchSupportTickets(): Promise<SupportTicket[]> {
  const payload = await requestJson<{ tickets: SupportTicket[] }>('/api/tickets')
  return payload.tickets
}

export async function createSupportTicket(input: {
  subject: string
  description: string
  requesterEmail: string
}): Promise<{ ticket: SupportTicket; eventId: string }> {
  return requestJson('/api/tickets', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function closeSupportTicket(
  ticketId: string,
): Promise<{ ticket: SupportTicket; eventId: string }> {
  return requestJson(`/api/tickets/${ticketId}/close`, { method: 'POST' })
}

export function readApiError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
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
