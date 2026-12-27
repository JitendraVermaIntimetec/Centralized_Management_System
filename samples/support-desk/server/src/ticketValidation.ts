import { SampleAppError } from './errors.js'

export const ticketSubjectMaxLength = 120
export const ticketDescriptionMaxLength = 500
export const requesterEmailMaxLength = 254

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type CreateTicketInput = {
  subject: string
  description: string
  requesterEmail: string
}

export function parseCreateTicketInput(body: unknown): CreateTicketInput {
  const payload = readObject(body)
  return {
    subject: readRequiredText(
      payload.subject,
      'Subject is required.',
      ticketSubjectMaxLength,
      'Subject must be 120 characters or fewer.',
    ),
    description: readRequiredText(
      payload.description,
      'Description is required.',
      ticketDescriptionMaxLength,
      'Description must be 500 characters or fewer.',
    ),
    requesterEmail: readRequesterEmail(payload.requesterEmail),
  }
}

export function parseTicketId(ticketId: string): string {
  const value = ticketId.trim()
  if (!value) {
    throw new SampleAppError(400, 'Ticket id is required.')
  }
  return value
}

function readRequesterEmail(value: unknown): string {
  const email = readRequiredText(
    value,
    'Requester email is required.',
    requesterEmailMaxLength,
    'Requester email must be 254 characters or fewer.',
  )
  if (!emailPattern.test(email)) {
    throw new SampleAppError(400, 'Enter a valid requester email.')
  }
  return email
}

function readRequiredText(
  value: unknown,
  requiredMessage: string,
  maxLength: number,
  maxLengthMessage: string,
): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new SampleAppError(400, requiredMessage)
  }

  const text = value.trim()
  if (text.length > maxLength) {
    throw new SampleAppError(400, maxLengthMessage)
  }
  return text
}

function readObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new SampleAppError(400, 'Ticket details are required.')
  }
  return body as Record<string, unknown>
}
