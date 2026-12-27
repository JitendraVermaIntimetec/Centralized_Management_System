import { randomUUID } from 'node:crypto'
import type { SampleAppConfig } from './config.js'
import { CmsClient } from './cmsClient.js'
import { SampleAppError } from './errors.js'
import type { IssueInvoiceInput } from './invoiceValidation.js'

export type BillingInvoiceSnapshot = {
  id: string
  customerName: string
  amount: number
  status: 'issued' | 'paid'
  createdAt: string
}

export class BillingInvoice {
  private status: 'issued' | 'paid'

  constructor(
    readonly id: string,
    readonly customerName: string,
    readonly amount: number,
    readonly createdAt: string,
    status: 'issued' | 'paid' = 'issued',
  ) {
    this.status = status
  }

  markPaid(): void {
    if (this.status === 'paid') {
      throw new SampleAppError(409, 'Invoice is already paid.')
    }
    this.status = 'paid'
  }

  toSnapshot(): BillingInvoiceSnapshot {
    return {
      id: this.id,
      customerName: this.customerName,
      amount: this.amount,
      status: this.status,
      createdAt: this.createdAt,
    }
  }
}

export class InvoiceStore {
  private readonly invoices: BillingInvoice[] = []

  list(): BillingInvoiceSnapshot[] {
    return this.invoices.map((invoice) => invoice.toSnapshot())
  }

  add(invoice: BillingInvoice): void {
    this.invoices.unshift(invoice)
  }

  findById(invoiceId: string): BillingInvoice | undefined {
    return this.invoices.find((invoice) => invoice.id === invoiceId)
  }
}

export class InvoiceService {
  constructor(
    private readonly config: SampleAppConfig,
    private readonly cmsClient: CmsClient,
    private readonly store: InvoiceStore,
  ) {}

  listInvoices(): BillingInvoiceSnapshot[] {
    return this.store.list()
  }

  async issueInvoice(
    input: IssueInvoiceInput,
  ): Promise<{ invoice: BillingInvoiceSnapshot; eventId: string }> {
    const snapshot = await this.cmsClient.fetchConfigurations()
    const prefix = this.readInvoicePrefix(snapshot)
    const invoice = new BillingInvoice(
      `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`,
      input.customerName,
      input.amount,
      new Date().toISOString(),
    )
    this.store.add(invoice)

    const eventId = `billing-issue-${invoice.id}`
    await this.cmsClient.submitAuditEvent({
      eventId,
      environment: this.config.environment,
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

    return { invoice: invoice.toSnapshot(), eventId }
  }

  async markInvoicePaid(
    invoiceId: string,
  ): Promise<{ invoice: BillingInvoiceSnapshot; eventId: string }> {
    const invoice = this.store.findById(invoiceId)
    if (!invoice) {
      throw new SampleAppError(404, 'Invoice was not found.')
    }

    invoice.markPaid()
    const eventId = `billing-pay-${invoice.id}`
    await this.cmsClient.submitAuditEvent({
      eventId,
      environment: this.config.environment,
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

    return { invoice: invoice.toSnapshot(), eventId }
  }

  private readInvoicePrefix(
    snapshot: Awaited<ReturnType<CmsClient['fetchConfigurations']>>,
  ): string {
    const value = this.cmsClient.readConfigurationValue(snapshot, 'INVOICE_PREFIX')
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim()
    }
    return 'INV'
  }
}
