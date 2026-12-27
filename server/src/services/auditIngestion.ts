import { z } from 'zod'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError } from '../http/objectId.js'
import type { AuthenticatedCredential } from '../middleware/requireApplicationCredential.js'
import {
  auditActorTypes,
  auditCategories,
  type AuditEventDocument,
  type PublicAuditEvent,
} from '../models/auditEvent.js'
import { applicationRepository } from '../repositories/applicationRepository.js'
import { auditEventRejectionRepository } from '../repositories/auditEventRejectionRepository.js'
import { auditEventRepository } from '../repositories/auditEventRepository.js'
import { environmentRepository } from '../repositories/environmentRepository.js'
import { auditEventPresenter } from './auditPresentation.js'

const maxChangesBytes = 16_384
const maxChangeFields = 50

const sensitiveFieldPattern =
  /(password|passwd|pwd|secret|token|authorization|api[_-]?key|private[_-]?key|credential|cookie)/i

const auditChangeSchema = z
  .object({
    before: z.unknown().optional(),
    after: z.unknown().optional(),
  })
  .strict()

const auditEventInputSchema = z
  .object({
    eventId: z
      .string()
      .trim()
      .min(1, 'Event id is required.')
      .max(128, 'Event id must be 128 characters or fewer.'),
    environment: z
      .string()
      .trim()
      .min(1, 'Environment is required.')
      .max(80, 'Environment must be 80 characters or fewer.'),
    eventTime: z.string().datetime('Enter a valid event time.'),
    actor: z.object({
      id: z
        .string()
        .trim()
        .min(1, 'Actor id is required.')
        .max(128, 'Actor id must be 128 characters or fewer.'),
      type: z.enum(auditActorTypes, 'Select a valid actor type.'),
    }),
    action: z
      .string()
      .trim()
      .min(1, 'Action is required.')
      .max(80, 'Action must be 80 characters or fewer.'),
    category: z.enum(auditCategories, 'Select a valid event category.').optional(),
    entity: z.object({
      type: z
        .string()
        .trim()
        .min(1, 'Entity type is required.')
        .max(80, 'Entity type must be 80 characters or fewer.'),
      id: z
        .string()
        .trim()
        .min(1, 'Entity id is required.')
        .max(128, 'Entity id must be 128 characters or fewer.'),
    }),
    summary: z
      .string()
      .trim()
      .max(500, 'Summary must be 500 characters or fewer.')
      .optional(),
    changes: z
      .record(
        z
          .string()
          .trim()
          .min(1, 'Change field names are required.')
          .max(80, 'Change field names must be 80 characters or fewer.'),
        auditChangeSchema,
      )
      .optional(),
    context: z
      .object({
        requestId: z
          .string()
          .trim()
          .max(128, 'Request id must be 128 characters or fewer.')
          .optional(),
        sourceIp: z
          .string()
          .trim()
          .max(64, 'Source IP must be 64 characters or fewer.')
          .optional(),
        userAgent: z
          .string()
          .trim()
          .max(512, 'User agent must be 512 characters or fewer.')
          .optional(),
      })
      .optional(),
  })
  .strict()

export type AuditEventInput = z.infer<typeof auditEventInputSchema>

export class AuditIngestionService {
  async ingestAuditEventForCredential(
    credential: AuthenticatedCredential,
    payload: unknown,
  ): Promise<{ event: PublicAuditEvent; duplicate: boolean }> {
    try {
      const input = this.parseAuditEventInput(payload)
      this.assertNoSensitiveAuditFields(input)
      this.assertChangesAreBounded(input.changes)
      return await this.storeAuditEvent(credential, input)
    } catch (error) {
      if (error instanceof HttpError && error.statusCode === 400) {
        await this.recordAuditEventRejection(
          credential.applicationId,
          payload,
          error.message,
        )
      }
      throw error
    }
  }

  parseAuditEventInput(payload: unknown): AuditEventInput {
    const parsed = auditEventInputSchema.safeParse(payload)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message ?? 'Audit event is invalid.',
      )
    }

    return parsed.data
  }

  assertNoSensitiveAuditFields(input: AuditEventInput): void {
    if (
      this.containsSensitiveFieldName(input.changes) ||
      this.containsSensitiveFieldName(input.context)
    ) {
      throw new HttpError(
        400,
        'Audit events cannot include passwords, tokens, or secret values.',
      )
    }
  }

  private assertChangesAreBounded(
    changes: AuditEventInput['changes'],
  ): void {
    if (!changes) {
      return
    }

    const fieldCount = Object.keys(changes).length
    if (fieldCount > maxChangeFields) {
      throw new HttpError(400, 'Changes cannot include more than 50 fields.')
    }

    if (Buffer.byteLength(JSON.stringify(changes), 'utf8') > maxChangesBytes) {
      throw new HttpError(400, 'Changes must be 16 KB or smaller.')
    }
  }

  private async storeAuditEvent(
    credential: AuthenticatedCredential,
    input: AuditEventInput,
  ): Promise<{ event: PublicAuditEvent; duplicate: boolean }> {
    const application = await applicationRepository.findById(
      credential.applicationId,
    )
    if (!application || application.status !== 'active') {
      throw new HttpError(401, 'Application credential is invalid.')
    }

    const environment = await this.findCredentialEnvironment(
      credential,
      input.environment,
    )
    const existing = await auditEventRepository.findOneByApplicationAndEventId(
      application._id,
      input.eventId,
    )
    if (existing) {
      return this.duplicateAuditEvent(credential, existing, application)
    }

    try {
      const created = await auditEventRepository.create({
        eventId: input.eventId,
        applicationId: application._id,
        environmentId: environment._id,
        actor: input.actor,
        action: input.action,
        category: input.category ?? '',
        entity: input.entity,
        summary: input.summary ?? '',
        changes: input.changes ?? {},
        context: input.context ?? {},
        eventTime: new Date(input.eventTime),
        receivedAt: new Date(),
      })

      return {
        event: auditEventPresenter.toPublic(created, application, environment.name),
        duplicate: false,
      }
    } catch (error) {
      if (!isDuplicateKeyError(error)) {
        throw error
      }

      const duplicate = await auditEventRepository.findOneByApplicationAndEventId(
        application._id,
        input.eventId,
      )
      if (!duplicate) {
        throw error
      }

      return this.duplicateAuditEvent(credential, duplicate, application)
    }
  }

  private async duplicateAuditEvent(
    credential: AuthenticatedCredential,
    event: AuditEventDocument,
    application: { name: string; appCode: string },
  ): Promise<{ event: PublicAuditEvent; duplicate: boolean }> {
    this.assertCredentialCanReadStoredEvent(credential, event)
    return {
      event: await this.presentStoredAuditEvent(event, application),
      duplicate: true,
    }
  }

  private assertCredentialCanReadStoredEvent(
    credential: AuthenticatedCredential,
    event: AuditEventDocument,
  ): void {
    const environmentId = event.environmentId ? String(event.environmentId) : ''
    if (!environmentId || !credential.environmentIds.includes(environmentId)) {
      throw new HttpError(
        409,
        'This event id already exists for an environment this credential cannot access.',
      )
    }
  }

  private async presentStoredAuditEvent(
    event: AuditEventDocument,
    application: { name: string; appCode: string },
  ) {
    const environment = event.environmentId
      ? await environmentRepository.findById(event.environmentId)
      : null

    return auditEventPresenter.toPublic(
      event,
      application,
      environment?.name ?? '',
    )
  }

  private async findCredentialEnvironment(
    credential: AuthenticatedCredential,
    environmentName: string,
  ) {
    const environments = await environmentRepository.findActiveByApplication(
      credential.applicationId,
    )
    const environment = environments.find(
      (candidate) =>
        candidate.name === environmentName ||
        candidate.name.toLowerCase() === environmentName.toLowerCase(),
    )
    if (!environment) {
      throw new HttpError(400, 'Enter a valid environment.')
    }
    if (!credential.environmentIds.includes(String(environment._id))) {
      throw new HttpError(403, 'This credential cannot submit events for that environment.')
    }

    return environment
  }

  private async recordAuditEventRejection(
    applicationId: string,
    payload: unknown,
    reason: string,
  ): Promise<void> {
    const eventId =
      typeof payload === 'object' &&
      payload !== null &&
      'eventId' in payload &&
      typeof payload.eventId === 'string'
        ? payload.eventId.slice(0, 128)
        : ''

    await auditEventRejectionRepository.create({
      applicationId,
      eventId,
      reason,
      receivedAt: new Date(),
    })
  }

  private containsSensitiveFieldName(value: unknown): boolean {
    if (Array.isArray(value)) {
      return value.some((entry) => this.containsSensitiveFieldName(entry))
    }

    if (typeof value !== 'object' || value === null) {
      return false
    }

    return Object.entries(value).some(
      ([key, nestedValue]) =>
        sensitiveFieldPattern.test(key) ||
        this.containsSensitiveFieldName(nestedValue),
    )
  }
}

export const auditIngestionService = new AuditIngestionService()

export function ingestAuditEventForCredential(
  credential: AuthenticatedCredential,
  payload: unknown,
): Promise<{ event: PublicAuditEvent; duplicate: boolean }> {
  return auditIngestionService.ingestAuditEventForCredential(credential, payload)
}

export function parseAuditEventInput(payload: unknown): AuditEventInput {
  return auditIngestionService.parseAuditEventInput(payload)
}

export function assertNoSensitiveAuditFields(input: AuditEventInput): void {
  auditIngestionService.assertNoSensitiveAuditFields(input)
}
