import { randomUUID } from 'node:crypto'
import type { SampleAppConfig } from './config.js'
import {
  fetchCmsConfigurations,
  readConfigurationValue,
  submitCmsAuditEvent,
} from './cmsClient.js'
import { SampleAppError } from './errors.js'

export type BillingInvoice = {
  id: string
  customerName: string
  amount: number
  status: 'issued' | 'paid'
  createdAt: string
}

const invoices: BillingInvoice[] = []

export function listBillingInvoices(): BillingInvoice[] {
  return [...invoices]
}

export async function issueBillingInvoice(
  config: SampleAppConfig,
  input: { customerName: string; amount: number },
): Promise<{ invoice: BillingInvoice; eventId: string }> {
  const snapshot = await fetchCmsConfigurations(config)
  const prefix = readInvoicePrefix(snapshot)
  const invoice: BillingInvoice = {
    id: `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`,
    customerName: input.customerName,
    amount: input.amount,
    status: 'issued',
    createdAt: new Date().toISOString(),
  }
  invoices.unshift(invoice)

  const eventId = `billing-issue-${invoice.id}`
  await submitCmsAuditEvent(config, {
    eventId,
    environment: config.environment,
    eventTime: invoice.createdAt,
    actor: { id: 'billing-clerk-1', type: 'USER' },
    action: 'CREATE',
    category: 'DATA_CHANGE',
    entity: { type: 'INVOICE', id: invoice.id },
    summary: `Issued invoice ${invoice.id}`,
    changes: {
      status: { after: 'issued' },
      amount: { after: invoice.amount },
    },
    context: { requestId: eventId },
  })

  return { invoice, eventId }
}

export async function markInvoicePaid(
  config: SampleAppConfig,
  invoiceId: string,
): Promise<{ invoice: BillingInvoice; eventId: string }> {
  const invoice = invoices.find((candidate) => candidate.id === invoiceId)
  if (!invoice) {
    throw new SampleAppError(404, 'Invoice was not found.')
  }
  if (invoice.status === 'paid') {
    throw new SampleAppError(409, 'Invoice is already paid.')
  }

  invoice.status = 'paid'
  const eventId = `billing-pay-${invoice.id}`
  await submitCmsAuditEvent(config, {
    eventId,
    environment: config.environment,
    eventTime: new Date().toISOString(),
    actor: { id: 'billing-clerk-1', type: 'USER' },
    action: 'UPDATE',
    category: 'DATA_CHANGE',
    entity: { type: 'INVOICE', id: invoice.id },
    summary: `Marked invoice ${invoice.id} as paid`,
    changes: {
      status: { before: 'issued', after: 'paid' },
    },
    context: { requestId: eventId },
  })

  return { invoice, eventId }
}

function readInvoicePrefix(
  snapshot: Awaited<ReturnType<typeof fetchCmsConfigurations>>,
): string {
  const value = readConfigurationValue(snapshot, 'INVOICE_PREFIX')
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim()
  }
  return 'INV'
}
