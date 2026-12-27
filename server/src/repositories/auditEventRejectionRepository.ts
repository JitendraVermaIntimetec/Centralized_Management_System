import { AuditEventRejection } from '../models/auditEventRejection.js'

export class AuditEventRejectionRepository {
  async create(input: {
    applicationId: string
    eventId: string
    reason: string
    receivedAt: Date
  }): Promise<void> {
    await AuditEventRejection.create(input)
  }
}

export const auditEventRejectionRepository = new AuditEventRejectionRepository()
