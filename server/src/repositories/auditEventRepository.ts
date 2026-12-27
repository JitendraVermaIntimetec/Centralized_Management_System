import { AuditEvent } from '../models/auditEvent.js'
import type { DocumentId } from './ids.js'

export class AuditEventRepository {
  findById(auditEventId: string) {
    return AuditEvent.findById(auditEventId)
  }

  findOneByApplicationAndEventId(applicationId: DocumentId, eventId: string) {
    return AuditEvent.findOne({ applicationId, eventId })
  }

  findPage(filter: Record<string, unknown>, skip: number, limit: number) {
    return AuditEvent.find(filter).sort({ eventTime: -1 }).skip(skip).limit(limit)
  }

  findForExport(filter: Record<string, unknown>, limit: number) {
    return AuditEvent.find(filter).sort({ eventTime: -1 }).limit(limit)
  }

  count(filter: Record<string, unknown>) {
    return AuditEvent.countDocuments(filter)
  }

  create(input: Record<string, unknown>) {
    return AuditEvent.create(input)
  }
}

export const auditEventRepository = new AuditEventRepository()
