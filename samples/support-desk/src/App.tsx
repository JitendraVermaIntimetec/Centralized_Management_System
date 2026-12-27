import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  closeSupportTicket,
  createSupportTicket,
  fetchSupportRuntime,
  fetchSupportTickets,
  readApiError,
  type SupportRuntime,
  type SupportTicket,
} from './api'
import {
  createTicketFormValidator,
  requesterEmailMaxLength,
  ticketDescriptionMaxLength,
  ticketSubjectMaxLength,
} from './ticketValidation'

export default function App() {
  const [runtime, setRuntime] = useState<SupportRuntime | null>(null)
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [requesterEmail, setRequesterEmail] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [lastEventId, setLastEventId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    void loadDesk()
  }, [])

  async function loadDesk() {
    setIsLoading(true)
    setErrorMessage('')
    try {
      const [nextRuntime, nextTickets] = await Promise.all([
        fetchSupportRuntime(),
        fetchSupportTickets(),
      ])
      setRuntime(nextRuntime)
      setTickets(nextTickets)
    } catch (error) {
      setRuntime(null)
      setErrorMessage(readApiError(error, 'Unable to load Support Desk.'))
    } finally {
      setIsLoading(false)
    }
  }

  async function handleCreateTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationMessage = createTicketFormValidator.validate({
      subject,
      description,
      requesterEmail,
    })
    if (validationMessage) {
      setErrorMessage(validationMessage)
      return
    }

    setIsSubmitting(true)
    setErrorMessage('')
    try {
      const created = await createSupportTicket({
        subject: subject.trim(),
        description: description.trim(),
        requesterEmail: requesterEmail.trim(),
      })
      setTickets((current) => [created.ticket, ...current])
      setLastEventId(created.eventId)
      setSubject('')
      setDescription('')
      setRequesterEmail('')
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to create the ticket.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCloseTicket(ticketId: string) {
    setErrorMessage('')
    try {
      const closed = await closeSupportTicket(ticketId)
      setTickets((current) =>
        current.map((ticket) =>
          ticket.id === closed.ticket.id ? closed.ticket : ticket,
        ),
      )
      setLastEventId(closed.eventId)
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to close the ticket.'))
    }
  }

  return (
    <main className="app-page">
      <header className="app-header">
        <p className="eyebrow">Sample application</p>
        <h1>Support Desk</h1>
        <p className="lede">
          Loads environment settings from CMS and records ticket activity as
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
              <span>Support email</span>
              <strong>{runtime.supportEmail || 'Not published'}</strong>
            </article>
          </section>

          <section className="panel-grid">
            <article className="panel">
              <h2>Active settings</h2>
              <dl>
                <div>
                  <dt>Ticket limit</dt>
                  <dd>{runtime.ticketLimit ?? 'Default 5'}</dd>
                </div>
                <div>
                  <dt>Feature enabled</dt>
                  <dd>
                    {runtime.featureEnabled === null
                      ? 'Not published'
                      : runtime.featureEnabled
                        ? 'Yes'
                        : 'No'}
                  </dd>
                </div>
                <div>
                  <dt>Scopes</dt>
                  <dd>{runtime.scopes.join(', ')}</dd>
                </div>
              </dl>
            </article>

            <article className="panel">
              <h2>Create ticket</h2>
              <form onSubmit={handleCreateTicket}>
                <label>
                  Subject
                  <input
                    value={subject}
                    onChange={(event) => setSubject(event.target.value)}
                    maxLength={ticketSubjectMaxLength}
                    required
                  />
                </label>
                <label>
                  Description
                  <textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    rows={4}
                    maxLength={ticketDescriptionMaxLength}
                    required
                  />
                </label>
                <label>
                  Requester email
                  <input
                    type="email"
                    value={requesterEmail}
                    onChange={(event) => setRequesterEmail(event.target.value)}
                    maxLength={requesterEmailMaxLength}
                    required
                  />
                </label>
                <button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Creating...' : 'Create ticket'}
                </button>
              </form>
              {lastEventId ? (
                <p className="muted">Last audit event: {lastEventId}</p>
              ) : null}
            </article>
          </section>

          <section className="panel">
            <h2>Tickets</h2>
            {tickets.length === 0 ? (
              <p className="muted">No tickets yet.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Id</th>
                    <th>Subject</th>
                    <th>Description</th>
                    <th>Requester</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((ticket) => (
                    <tr key={ticket.id}>
                      <td>{ticket.id}</td>
                      <td>{ticket.subject}</td>
                      <td>{ticket.description}</td>
                      <td>{ticket.requesterEmail}</td>
                      <td>{ticket.status}</td>
                      <td>
                        {ticket.status === 'open' ? (
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => handleCloseTicket(ticket.id)}
                          >
                            Close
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

      <button type="button" className="secondary reload" onClick={() => void loadDesk()}>
        Reload configuration
      </button>
    </main>
  )
}
