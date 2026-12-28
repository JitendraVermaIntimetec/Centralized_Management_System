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

  findPage(filter: Record<string, unknown>, skip: number, limit: number) {
    return AuditEventRejection.find(filter)
      .sort({ receivedAt: -1 })
      .skip(skip)
      .limit(limit)
  }

  count(filter: Record<string, unknown>) {
    return AuditEventRejection.countDocuments(filter)
  }
}

export const auditEventRejectionRepository = new AuditEventRejectionRepository()
