import type { SampleAppConfig } from './config.js'
import type { CmsAuditEventInput, CmsClient } from './cmsClient.js'

export type SampleAuditInput = Omit<
  CmsAuditEventInput,
  'environment' | 'actor' | 'context'
>

export class AuditLogger {
  constructor(
    private readonly config: SampleAppConfig,
    private readonly cmsClient: CmsClient,
    private readonly actor: CmsAuditEventInput['actor'],
  ) {}

  record(input: SampleAuditInput) {
    return this.cmsClient.submitAuditEvent({
      eventId: input.eventId,
      environment: this.config.environment,
      eventTime: input.eventTime,
      actor: this.actor,
      action: input.action,
      category: input.category,
      entity: input.entity,
      summary: input.summary,
      changes: input.changes,
      context: { requestId: input.eventId },
    })
  }
}
