export type BillingRuntime = {
  application: string
  environment: string
  scopes: string[]
  version: number
  invoicePrefix: string
  paymentTimeoutMs: number | null
  paymentProviderConfigured: boolean
  configurations: Record<string, unknown>
}

export type BillingInvoice = {
  id: string
  customerName: string
  amount: number
  status: 'issued' | 'paid'
  createdAt: string
}

export async function fetchBillingRuntime(): Promise<BillingRuntime> {
  return requestJson<BillingRuntime>('/api/runtime')
}

export async function fetchBillingInvoices(): Promise<BillingInvoice[]> {
  const payload = await requestJson<{ invoices: BillingInvoice[] }>('/api/invoices')
  return payload.invoices
}

export async function issueBillingInvoice(input: {
  customerName: string
  amount: number
}): Promise<{ invoice: BillingInvoice; eventId: string }> {
  return requestJson('/api/invoices', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function markInvoicePaid(
  invoiceId: string,
): Promise<{ invoice: BillingInvoice; eventId: string }> {
  return requestJson(`/api/invoices/${invoiceId}/pay`, { method: 'POST' })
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
