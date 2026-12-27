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

export class BillingPortalApi {
  async fetchRuntime(): Promise<BillingRuntime> {
    return this.requestJson<BillingRuntime>('/api/runtime')
  }

  async fetchInvoices(): Promise<BillingInvoice[]> {
    const payload = await this.requestJson<{ invoices: BillingInvoice[] }>(
      '/api/invoices',
    )
    return payload.invoices
  }

  issueInvoice(input: {
    customerName: string
    amount: number
  }): Promise<{ invoice: BillingInvoice; eventId: string }> {
    return this.requestJson('/api/invoices', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  markPaid(
    invoiceId: string,
  ): Promise<{ invoice: BillingInvoice; eventId: string }> {
    return this.requestJson(`/api/invoices/${invoiceId}/pay`, { method: 'POST' })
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

export const billingPortalApi = new BillingPortalApi()

export function fetchBillingRuntime(): Promise<BillingRuntime> {
  return billingPortalApi.fetchRuntime()
}

export function fetchBillingInvoices(): Promise<BillingInvoice[]> {
  return billingPortalApi.fetchInvoices()
}

export function issueBillingInvoice(input: {
  customerName: string
  amount: number
}): Promise<{ invoice: BillingInvoice; eventId: string }> {
  return billingPortalApi.issueInvoice(input)
}

export function markInvoicePaid(
  invoiceId: string,
): Promise<{ invoice: BillingInvoice; eventId: string }> {
  return billingPortalApi.markPaid(invoiceId)
}

export function readApiError(error: unknown, fallback: string): string {
  return billingPortalApi.readError(error, fallback)
}
