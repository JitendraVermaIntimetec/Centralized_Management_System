import { SampleAppError } from './errors.js'

export const customerNameMaxLength = 120
export const invoiceAmountMax = 1_000_000

export type IssueInvoiceInput = {
  customerName: string
  amount: number
}

export class InvoiceValidator {
  parseIssueInvoiceInput(body: unknown): IssueInvoiceInput {
    const payload = this.readObject(body)
    return {
      customerName: this.readCustomerName(payload.customerName),
      amount: this.readAmount(payload.amount),
    }
  }

  parseInvoiceId(invoiceId: string): string {
    const value = invoiceId.trim()
    if (!value) {
      throw new SampleAppError(400, 'Invoice id is required.')
    }
    return value
  }

  private readCustomerName(value: unknown): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new SampleAppError(400, 'Customer name is required.')
    }

    const customerName = value.trim()
    if (customerName.length > customerNameMaxLength) {
      throw new SampleAppError(400, 'Customer name must be 120 characters or fewer.')
    }
    return customerName
  }

  private readAmount(value: unknown): number {
    if (value === undefined || value === null || value === '') {
      throw new SampleAppError(400, 'Amount is required.')
    }

    const amount = typeof value === 'number' ? value : Number(value)
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new SampleAppError(400, 'Enter a valid invoice amount.')
    }
    if (amount > invoiceAmountMax) {
      throw new SampleAppError(400, 'Amount must be 1000000 or less.')
    }
    if (!this.hasAtMostTwoDecimalPlaces(amount)) {
      throw new SampleAppError(400, 'Amount can have at most 2 decimal places.')
    }
    return amount
  }

  private hasAtMostTwoDecimalPlaces(amount: number): boolean {
    return Math.round(amount * 100) === amount * 100
  }

  private readObject(body: unknown): Record<string, unknown> {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new SampleAppError(400, 'Invoice details are required.')
    }
    return body as Record<string, unknown>
  }
}
