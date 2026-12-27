import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  fetchBillingInvoices,
  fetchBillingRuntime,
  issueBillingInvoice,
  markInvoicePaid,
  readApiError,
  type BillingInvoice,
  type BillingRuntime,
} from './api'
import {
  customerNameMaxLength,
  issueInvoiceFormValidator,
} from './invoiceValidation'

export default function App() {
  const [runtime, setRuntime] = useState<BillingRuntime | null>(null)
  const [invoices, setInvoices] = useState<BillingInvoice[]>([])
  const [customerName, setCustomerName] = useState('')
  const [amount, setAmount] = useState('120')
  const [errorMessage, setErrorMessage] = useState('')
  const [lastEventId, setLastEventId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    void loadPortal()
  }, [])

  async function loadPortal() {
    setIsLoading(true)
    setErrorMessage('')
    try {
      const [nextRuntime, nextInvoices] = await Promise.all([
        fetchBillingRuntime(),
        fetchBillingInvoices(),
      ])
      setRuntime(nextRuntime)
      setInvoices(nextInvoices)
    } catch (error) {
      setRuntime(null)
      setErrorMessage(readApiError(error, 'Unable to load Billing Portal.'))
    } finally {
      setIsLoading(false)
    }
  }

  async function handleIssueInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationMessage = issueInvoiceFormValidator.validate({
      customerName,
      amount,
    })
    if (validationMessage) {
      setErrorMessage(validationMessage)
      return
    }

    setIsSubmitting(true)
    setErrorMessage('')
    try {
      const created = await issueBillingInvoice({
        customerName: customerName.trim(),
        amount: Number(amount),
      })
      setInvoices((current) => [created.invoice, ...current])
      setLastEventId(created.eventId)
      setCustomerName('')
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to issue the invoice.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleMarkPaid(invoiceId: string) {
    setErrorMessage('')
    try {
      const paid = await markInvoicePaid(invoiceId)
      setInvoices((current) =>
        current.map((invoice) =>
          invoice.id === paid.invoice.id ? paid.invoice : invoice,
        ),
      )
      setLastEventId(paid.eventId)
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to mark the invoice paid.'))
    }
  }

  return (
    <main className="app-page">
      <header className="app-header">
        <p className="eyebrow">Sample application</p>
        <h1>Billing Portal</h1>
        <p className="lede">
          Loads environment settings from CMS and records invoice activity as
          audit events.
        </p>
      </header>

      {isLoading ? <p className="status">Loading CMS configuration...</p> : null}
      {errorMessage ? <p className="banner banner-error">{errorMessage}</p> : null}

      {runtime ? (
        <>
          <section className="status-row">
            <article>
              <span>Application</span>
              <strong>{runtime.application}</strong>
            </article>
            <article>
              <span>Environment</span>
              <strong>{runtime.environment}</strong>
            </article>
            <article>
              <span>Config version</span>
              <strong>{runtime.version}</strong>
            </article>
            <article>
              <span>Invoice prefix</span>
              <strong>{runtime.invoicePrefix || 'INV'}</strong>
            </article>
          </section>

          <section className="panel-grid">
            <article className="panel">
              <h2>Active settings</h2>
              <dl>
                <div>
                  <dt>Payment timeout</dt>
                  <dd>
                    {runtime.paymentTimeoutMs === null
                      ? 'Not published'
                      : `${runtime.paymentTimeoutMs} ms`}
                  </dd>
                </div>
                <div>
                  <dt>Payment provider key</dt>
                  <dd>
                    {runtime.paymentProviderConfigured ? 'Configured' : 'Missing'}
                  </dd>
                </div>
                <div>
                  <dt>Scopes</dt>
                  <dd>{runtime.scopes.join(', ')}</dd>
                </div>
              </dl>
            </article>

            <article className="panel">
              <h2>Issue invoice</h2>
              <form onSubmit={handleIssueInvoice}>
                <label>
                  Customer
                  <input
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    maxLength={customerNameMaxLength}
                    required
                  />
                </label>
                <label>
                  Amount
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    required
                  />
                </label>
                <button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Issuing...' : 'Issue invoice'}
                </button>
              </form>
              {lastEventId ? (
                <p className="muted">Last audit event: {lastEventId}</p>
              ) : null}
            </article>
          </section>

          <section className="panel">
            <h2>Invoices</h2>
            {invoices.length === 0 ? (
              <p className="muted">No invoices yet.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Id</th>
                    <th>Customer</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice.id}>
                      <td>{invoice.id}</td>
                      <td>{invoice.customerName}</td>
                      <td>{invoice.amount}</td>
                      <td>{invoice.status}</td>
                      <td>
                        {invoice.status === 'issued' ? (
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => handleMarkPaid(invoice.id)}
                          >
                            Mark paid
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      ) : null}

      <button type="button" className="secondary reload" onClick={() => void loadPortal()}>
        Reload configuration
      </button>
    </main>
  )
}
