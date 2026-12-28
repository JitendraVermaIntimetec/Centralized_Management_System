import { randomUUID } from 'node:crypto'
import type { AuditCategory } from '../models/auditEvent.js'
import { auditEventRepository } from '../repositories/auditEventRepository.js'
import { membershipRepository } from '../repositories/membershipRepository.js'

export type CmsAuditActionInput = {
  actorId: string
  applicationId?: string | null
  environmentId?: string | null
  action: string
  category: AuditCategory
  entityType: string
  entityId: string
  summary: string
  changes?: Record<string, { before?: unknown; after?: unknown }>
}

export class AuditRecorder {
  async recordCmsAction(input: CmsAuditActionInput): Promise<void> {
    const recordedAt = new Date()
    await auditEventRepository.create({
      eventId: this.eventId(input),
      applicationId: input.applicationId ?? null,
      environmentId: input.environmentId ?? null,
      actor: { id: input.actorId, type: 'USER' },
      action: input.action,
      category: input.category,
      entity: { type: input.entityType, id: input.entityId },
      summary: input.summary,
      changes: input.changes ?? {},
      context: {},
      eventTime: recordedAt,
      receivedAt: recordedAt,
    })
  }

  async recordCmsActionForUserApplications(
    userId: string,
    input: Omit<CmsAuditActionInput, 'actorId' | 'applicationId'>,
  ): Promise<void> {
    const memberships = await membershipRepository.findByUserId(userId)
    if (memberships.length === 0) {
      await this.recordCmsAction({
        ...input,
        actorId: userId,
        applicationId: null,
      })
      return
    }

    for (const membership of memberships) {
      await this.recordCmsAction({
        ...input,
        actorId: userId,
        applicationId: String(membership.applicationId),
      })
    }
  }

  private eventId(input: CmsAuditActionInput): string {
    return `cms-${input.action.toLowerCase()}-${input.entityId}-${randomUUID()}`.slice(
      0,
      128,
    )
  }
}

export const auditRecorder = new AuditRecorder()
