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

const maxChangesBytes = 16_384
const maxChangeFields = 50

// Field names are checked. Values in summary or change payloads are not scanned.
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

export async function ingestAuditEventForCredential(
  credential: AuthenticatedCredential,
  payload: unknown,
): Promise<{ event: PublicAuditEvent; duplicate: boolean }> {
  try {
    const input = parseAuditEventInput(payload)
    assertNoSensitiveAuditFields(input)
    assertChangesAreBounded(input.changes)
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
  if (
    containsSensitiveFieldName(input.changes) ||
    containsSensitiveFieldName(input.context)
  ) {
    throw new HttpError(
      400,
      'Audit events cannot include passwords, tokens, or secret values.',
    )
  }
}

function assertChangesAreBounded(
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
    return duplicateAuditEvent(credential, existing, application)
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

    return duplicateAuditEvent(credential, duplicate, application)
  }
}

async function duplicateAuditEvent(
  credential: AuthenticatedCredential,
  event: InstanceType<typeof AuditEvent>,
  application: { name: string; appCode: string },
): Promise<{ event: PublicAuditEvent; duplicate: boolean }> {
  assertCredentialCanReadStoredEvent(credential, event)
  return {
    event: await presentStoredAuditEvent(event, application),
    duplicate: true,
  }
}

function assertCredentialCanReadStoredEvent(
  credential: AuthenticatedCredential,
  event: InstanceType<typeof AuditEvent>,
): void {
  const environmentId = event.environmentId ? String(event.environmentId) : ''
  if (!environmentId || !credential.environmentIds.includes(environmentId)) {
    throw new HttpError(
      409,
      'This event id already exists for an environment this credential cannot access.',
    )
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
      ? payload.eventId.slice(0, 128)
      : ''

  await AuditEventRejection.create({
    applicationId,
    eventId,
    reason,
    receivedAt: new Date(),
  })
}

function containsSensitiveFieldName(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((entry) => containsSensitiveFieldName(entry))
  }

  if (typeof value !== 'object' || value === null) {
    return false
  }

  return Object.entries(value).some(
    ([key, nestedValue]) =>
      sensitiveFieldPattern.test(key) || containsSensitiveFieldName(nestedValue),
  )
}
