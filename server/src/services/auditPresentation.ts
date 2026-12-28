import type {
  AuditEventDocument,
  PublicAuditEvent,
} from '../models/auditEvent.js'

export class AuditEventPresenter {
  toPublic(
    event: AuditEventDocument,
    application: { name: string; appCode: string },
    environmentName: string,
  ): PublicAuditEvent {
    return {
      id: String(event._id),
      eventId: event.eventId,
      applicationId: event.applicationId ? String(event.applicationId) : '',
      applicationName: application.name,
      appCode: application.appCode,
      environmentId: event.environmentId ? String(event.environmentId) : '',
      environmentName,
      actor: event.actor,
      action: event.action,
      category: event.category,
      entity: event.entity,
      summary: event.summary,
      changes: event.changes ?? {},
      context: event.context ?? {},
      eventTime: event.eventTime.toISOString(),
      receivedAt: event.receivedAt.toISOString(),
    }
  }
}

export const auditEventPresenter = new AuditEventPresenter()

export function toPublicAuditEvent(
  event: AuditEventDocument,
  application: { name: string; appCode: string },
  environmentName: string,
): PublicAuditEvent {
  return auditEventPresenter.toPublic(event, application, environmentName)
}
