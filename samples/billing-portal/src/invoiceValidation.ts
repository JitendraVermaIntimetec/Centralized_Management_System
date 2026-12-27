export const customerNameMaxLength = 120
export const invoiceAmountMax = 1_000_000

export class IssueInvoiceFormValidator {
  validate(input: { customerName: string; amount: string }): string {
    const customerName = input.customerName.trim()
    if (!customerName) {
      return 'Customer name is required.'
    }
    if (customerName.length > customerNameMaxLength) {
      return 'Customer name must be 120 characters or fewer.'
    }
    if (!input.amount.trim()) {
      return 'Amount is required.'
    }

    const amount = Number(input.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      return 'Enter a valid invoice amount.'
    }
    if (amount > invoiceAmountMax) {
      return 'Amount must be 1000000 or less.'
    }
    if (Math.round(amount * 100) !== amount * 100) {
      return 'Amount can have at most 2 decimal places.'
    }
    return ''
  }
}

export const issueInvoiceFormValidator = new IssueInvoiceFormValidator()
