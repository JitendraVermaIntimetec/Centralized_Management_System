import { z } from 'zod'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError } from '../http/objectId.js'
import type { AuthenticatedCredential } from '../middleware/requireApplicationCredential.js'
import {
  AuditEvent,
  auditActorTypes,
  auditCategories,
  type PublicAuditEvent,
} from '../models/auditEvent.js'
import { AuditEventRejection } from '../models/auditEventRejection.js'
import { Application } from '../models/application.js'
import { Environment } from '../models/environment.js'
import { toPublicAuditEvent } from './auditPresentation.js'

const sensitiveFieldPattern =
  /(password|passwd|secret|token|authorization|api[_-]?key|credential)/i

const auditEventInputSchema = z
  .object({
    eventId: z.string().trim().min(1, 'Event id is required.'),
    environment: z.string().trim().min(1, 'Environment is required.'),
    eventTime: z.string().datetime('Enter a valid event time.'),
    actor: z.object({
      id: z.string().trim().min(1, 'Actor id is required.'),
      type: z.enum(auditActorTypes, 'Select a valid actor type.'),
    }),
    action: z.string().trim().min(1, 'Action is required.'),
    category: z.enum(auditCategories, 'Select a valid event category.').optional(),
    entity: z.object({
      type: z.string().trim().min(1, 'Entity type is required.'),
      id: z.string().trim().min(1, 'Entity id is required.'),
    }),
    summary: z.string().trim().optional(),
    changes: z.record(z.string(), z.unknown()).optional(),
    context: z
      .object({
        requestId: z.string().trim().optional(),
        sourceIp: z.string().trim().optional(),
        userAgent: z.string().trim().optional(),
      })
      .optional(),
  })
  .strict()

export type AuditEventInput = z.infer<typeof auditEventInputSchema>

export async function ingestAuditEventForCredential(
  credential: AuthenticatedCredential,
  payload: unknown,
): Promise<{ event: PublicAuditEvent; duplicate: boolean }> {
  try {
    const input = parseAuditEventInput(payload)
    assertNoSensitiveAuditFields(input)
    return await storeAuditEvent(credential, input)
  } catch (error) {
    if (error instanceof HttpError && error.statusCode === 400) {
      await recordAuditEventRejection(credential.applicationId, payload, error.message)
    }
    throw error
  }
}

export function parseAuditEventInput(payload: unknown): AuditEventInput {
  const parsed = auditEventInputSchema.safeParse(payload)
  if (!parsed.success) {
    throw new HttpError(
      400,
      parsed.error.issues[0]?.message ?? 'Audit event is invalid.',
    )
  }

  return parsed.data
}

export function assertNoSensitiveAuditFields(input: AuditEventInput): void {
  if (containsSensitiveField(input.changes) || containsSensitiveField(input.context)) {
    throw new HttpError(
      400,
      'Audit events cannot include passwords, tokens, or secret values.',
    )
  }
}

async function storeAuditEvent(
  credential: AuthenticatedCredential,
  input: AuditEventInput,
): Promise<{ event: PublicAuditEvent; duplicate: boolean }> {
  const application = await Application.findById(credential.applicationId)
  if (!application || application.status !== 'active') {
    throw new HttpError(401, 'Application credential is invalid.')
  }

  const environment = await findCredentialEnvironment(
    credential,
    input.environment,
  )
  const existing = await AuditEvent.findOne({
    applicationId: application._id,
    eventId: input.eventId,
  })
  if (existing) {
    return {
      event: await presentStoredAuditEvent(existing, application),
      duplicate: true,
    }
  }

  try {
    const created = await AuditEvent.create({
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
      event: toPublicAuditEvent(created, application, environment.name),
      duplicate: false,
    }
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error
    }

    const duplicate = await AuditEvent.findOne({
      applicationId: application._id,
      eventId: input.eventId,
    })
    if (!duplicate) {
      throw error
    }

    return {
      event: await presentStoredAuditEvent(duplicate, application),
      duplicate: true,
    }
  }
}

async function presentStoredAuditEvent(
  event: InstanceType<typeof AuditEvent>,
  application: { name: string; appCode: string },
) {
  const environment = event.environmentId
    ? await Environment.findById(event.environmentId)
    : null

  return toPublicAuditEvent(event, application, environment?.name ?? '')
}

async function findCredentialEnvironment(
  credential: AuthenticatedCredential,
  environmentName: string,
) {
  const environments = await Environment.find({
    applicationId: credential.applicationId,
    status: 'active',
  })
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

async function recordAuditEventRejection(
  applicationId: string,
  payload: unknown,
  reason: string,
): Promise<void> {
  const eventId =
    typeof payload === 'object' &&
    payload !== null &&
    'eventId' in payload &&
    typeof payload.eventId === 'string'
      ? payload.eventId
      : ''

  await AuditEventRejection.create({
    applicationId,
    eventId,
    reason,
    receivedAt: new Date(),
  })
}

function containsSensitiveField(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((entry) => containsSensitiveField(entry))
  }

  if (typeof value !== 'object' || value === null) {
    return false
  }

  return Object.entries(value).some(
    ([key, nestedValue]) =>
      sensitiveFieldPattern.test(key) || containsSensitiveField(nestedValue),
  )
}
