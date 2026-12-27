export const ticketSubjectMaxLength = 120
export const ticketDescriptionMaxLength = 500
export const requesterEmailMaxLength = 254

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export class CreateTicketFormValidator {
  validate(input: {
    subject: string
    description: string
    requesterEmail: string
  }): string {
    const subject = input.subject.trim()
    const description = input.description.trim()
    const requesterEmail = input.requesterEmail.trim()

    if (!subject) {
      return 'Subject is required.'
    }
    if (subject.length > ticketSubjectMaxLength) {
      return 'Subject must be 120 characters or fewer.'
    }
    if (!description) {
      return 'Description is required.'
    }
    if (description.length > ticketDescriptionMaxLength) {
      return 'Description must be 500 characters or fewer.'
    }
    if (!requesterEmail) {
      return 'Requester email is required.'
    }
    if (requesterEmail.length > requesterEmailMaxLength) {
      return 'Requester email must be 254 characters or fewer.'
    }
    if (!emailPattern.test(requesterEmail)) {
      return 'Enter a valid requester email.'
    }
    return ''
  }
}

export const createTicketFormValidator = new CreateTicketFormValidator()
