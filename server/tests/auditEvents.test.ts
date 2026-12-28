import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { HttpError } from '../src/http/errors.js'
import type { AuthenticatedCredential } from '../src/middleware/requireApplicationCredential.js'
import { Application } from '../src/models/application.js'
import { AuditEvent } from '../src/models/auditEvent.js'
import { AuditEventRejection } from '../src/models/auditEventRejection.js'
import { Environment } from '../src/models/environment.js'
import { Membership } from '../src/models/membership.js'
import { User, type PublicUser } from '../src/models/user.js'
import { ingestAuditEventForCredential } from '../src/services/auditIngestion.js'
import { auditRejectionSearchService } from '../src/services/auditRejectionSearch.js'
import {
  exportAuditEventsForUser,
  getAuditEventForUser,
  searchAuditEventsForUser,
} from '../src/services/auditSearch.js'

const testDatabaseUri = 'mongodb://127.0.0.1:27017/cms-audit-service-test'

describe('audit event services', () => {
  let admin: PublicUser
  let auditor: PublicUser
  let outsider: PublicUser
  let superAdmin: PublicUser
  let applicationId = ''
  let environmentId = ''
  let credential: AuthenticatedCredential

  before(async () => {
    await mongoose.connect(testDatabaseUri)
    await mongoose.connection.dropDatabase()

    const adminUser = await User.create({
      name: 'Admin',
      email: 'admin-audit-test@example.com',
      passwordHash: 'hash',
      role: 'application_admin',
      status: 'active',
    })
    const auditorUser = await User.create({
      name: 'Auditor',
      email: 'auditor-audit-test@example.com',
      passwordHash: 'hash',
      role: 'auditor',
      status: 'active',
    })
    const outsiderUser = await User.create({
      name: 'Outsider',
      email: 'outsider-audit-test@example.com',
      passwordHash: 'hash',
      role: 'developer',
      status: 'active',
    })
    const superAdminUser = await User.create({
      name: 'Super Admin',
      email: 'super-admin-audit-test@example.com',
      passwordHash: 'hash',
      role: 'super_admin',
      status: 'active',
    })

    admin = toPublicUser(adminUser)
    auditor = toPublicUser(auditorUser)
    outsider = toPublicUser(outsiderUser)
    superAdmin = toPublicUser(superAdminUser)

    const application = await Application.create({
      appCode: 'AUDITTEST',
      name: 'Audit Test',
      description: 'Audit test application',
      status: 'active',
      createdBy: adminUser._id,
    })
    applicationId = String(application._id)

    const environment = await Environment.create({
      applicationId: application._id,
      name: 'Development',
      status: 'active',
    })
    environmentId = String(environment._id)

    await Membership.create({
      userId: adminUser._id,
      applicationId: application._id,
      role: 'application_admin',
      createdBy: adminUser._id,
    })
    await Membership.create({
      userId: auditorUser._id,
      applicationId: application._id,
      role: 'auditor',
      createdBy: adminUser._id,
    })

    credential = {
      id: 'credential-audit',
      applicationId,
      environmentIds: [environmentId],
      scopes: ['audit:write'],
    }
  })

  after(async () => {
    await mongoose.disconnect()
  })

  it('stores a valid event with the authenticated application and receivedAt', async () => {
    const result = await ingestAuditEventForCredential(
      credential,
      validEvent('evt-1'),
    )

    assert.equal(result.duplicate, false)
    assert.equal(result.event.applicationId, applicationId)
    assert.equal(result.event.appCode, 'AUDITTEST')
    assert.equal(result.event.environmentName, 'Development')
    assert.equal(result.event.actor.id, 'user-101')
    assert.ok(result.event.receivedAt)
  })

  it('stores an event that omits summary and category', async () => {
    const event = validEvent('evt-optional')
    const eventWithoutOptionalFields = {
      eventId: event.eventId,
      environment: event.environment,
      eventTime: event.eventTime,
      actor: event.actor,
      action: event.action,
      entity: event.entity,
      changes: event.changes,
      context: event.context,
    }

    const result = await ingestAuditEventForCredential(
      credential,
      eventWithoutOptionalFields,
    )

    assert.equal(result.duplicate, false)
    assert.equal(result.event.summary, '')
    assert.equal(result.event.category, '')
  })

  it('rejects a malformed event and records the reason', async () => {
    await assert.rejects(
      () => ingestAuditEventForCredential(credential, { eventId: 'evt-bad' }),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 400,
    )

    const rejection = await AuditEventRejection.findOne({ eventId: 'evt-bad' })
    assert.equal(rejection?.reason.length ? true : false, true)
    assert.equal(await AuditEvent.countDocuments({ eventId: 'evt-bad' }), 0)
  })

  it('rejects sensitive fields and does not store the event', async () => {
    await assert.rejects(
      () =>
        ingestAuditEventForCredential(credential, {
          ...validEvent('evt-secret'),
          changes: { password: { before: 'old', after: 'new' } },
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 400 &&
        error.message ===
          'Audit events cannot include passwords, tokens, or secret values.',
    )

    assert.equal(await AuditEvent.countDocuments({ eventId: 'evt-secret' }), 0)
  })

  it('returns the original event when the same event id is retried', async () => {
    const first = await ingestAuditEventForCredential(
      credential,
      validEvent('evt-dup'),
    )
    const second = await ingestAuditEventForCredential(credential, {
      ...validEvent('evt-dup'),
      summary: 'Changed summary should not replace the stored event',
    })

    assert.equal(second.duplicate, true)
    assert.equal(second.event.id, first.event.id)
    assert.equal(second.event.summary, first.event.summary)
    assert.equal(await AuditEvent.countDocuments({ eventId: 'evt-dup' }), 1)
  })

  it('does not return a stored event from an environment the credential cannot access', async () => {
    const production = await Environment.create({
      applicationId,
      name: 'Production',
      status: 'active',
    })
    const productionCredential: AuthenticatedCredential = {
      ...credential,
      id: 'credential-audit-production',
      environmentIds: [String(production._id)],
    }

    await ingestAuditEventForCredential(productionCredential, {
      ...validEvent('evt-prod'),
      environment: 'Production',
      changes: {
        email: { before: 'prod-old@example.com', after: 'prod-new@example.com' },
      },
    })

    await assert.rejects(
      () =>
        ingestAuditEventForCredential(credential, {
          ...validEvent('evt-prod'),
          environment: 'Development',
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 409 &&
        error.message ===
          'This event id already exists for an environment this credential cannot access.',
    )
  })

  it('rejects oversized fields, unbounded changes, and extra sensitive key names', async () => {
    await assert.rejects(
      () =>
        ingestAuditEventForCredential(credential, {
          ...validEvent('evt-long'),
          eventId: 'e'.repeat(129),
        }),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 400,
    )

    await assert.rejects(
      () =>
        ingestAuditEventForCredential(credential, {
          ...validEvent('evt-shape'),
          changes: { field: 'password', before: 'x', after: 'y' },
        }),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 400,
    )

    await assert.rejects(
      () =>
        ingestAuditEventForCredential(credential, {
          ...validEvent('evt-private'),
          changes: { privateKey: { before: 'old', after: 'new' } },
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 400 &&
        error.message ===
          'Audit events cannot include passwords, tokens, or secret values.',
    )
  })

  it('searches by actor, action, entity, and correlation id', async () => {
    await ingestAuditEventForCredential(credential, {
      ...validEvent('evt-search'),
      actor: { id: 'user-search', type: 'USER' },
      action: 'DELETE',
      entity: { type: 'INVOICE', id: 'inv-9' },
      context: { requestId: 'corr-9' },
    })

    const byActor = await searchAuditEventsForUser(auditor, {
      applicationId,
      actorId: 'user-search',
      page: 1,
      pageSize: 25,
    })
    const byAction = await searchAuditEventsForUser(admin, {
      applicationId,
      action: 'DELETE',
      page: 1,
      pageSize: 25,
    })
    const byEntity = await searchAuditEventsForUser(admin, {
      applicationId,
      entityType: 'INVOICE',
      entityId: 'inv-9',
      page: 1,
      pageSize: 25,
    })
    const byCorrelation = await searchAuditEventsForUser(admin, {
      applicationId,
      correlationId: 'corr-9',
      page: 1,
      pageSize: 25,
    })

    assert.equal(byActor.total, 1)
    assert.equal(byAction.events[0]?.eventId, 'evt-search')
    assert.equal(byEntity.events[0]?.entity.id, 'inv-9')
    assert.equal(byCorrelation.events[0]?.context.requestId, 'corr-9')
  })

  it('searches by category', async () => {
    await ingestAuditEventForCredential(credential, {
      ...validEvent('evt-category'),
      category: 'ACCESS',
      action: 'LOGIN',
    })

    const byCategory = await searchAuditEventsForUser(admin, {
      applicationId,
      category: 'ACCESS',
      action: 'LOGIN',
      page: 1,
      pageSize: 25,
    })
    const otherCategory = await searchAuditEventsForUser(admin, {
      applicationId,
      category: 'CONFIGURATION',
      action: 'LOGIN',
      page: 1,
      pageSize: 25,
    })

    assert.equal(byCategory.total, 1)
    assert.equal(byCategory.events[0]?.eventId, 'evt-category')
    assert.equal(otherCategory.total, 0)
  })

  it('lets a Super Admin review rejected events and forbids other roles', async () => {
    await assert.rejects(
      () => ingestAuditEventForCredential(credential, { eventId: 'evt-rejected-list' }),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 400,
    )

    const listed = await auditRejectionSearchService.listForSuperAdmin(superAdmin, {
      applicationId,
      page: 1,
      pageSize: 25,
    })
    assert.equal(
      listed.rejections.some((rejection) => rejection.eventId === 'evt-rejected-list'),
      true,
    )

    await assert.rejects(
      () =>
        auditRejectionSearchService.listForSuperAdmin(admin, {
          page: 1,
          pageSize: 25,
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 403 &&
        error.message === 'Only a Super Admin can do this.',
    )
  })

  it('hides audit events from users without application access', async () => {
    await assert.rejects(
      () =>
        searchAuditEventsForUser(outsider, {
          applicationId,
          page: 1,
          pageSize: 25,
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 403 &&
        error.message === 'You do not have access to this application.',
    )

    const stored = await AuditEvent.findOne({ eventId: 'evt-1' })
    await assert.rejects(
      () => getAuditEventForUser(outsider, String(stored?._id)),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 403,
    )
  })

  it('exports permitted events as CSV and records the export', async () => {
    const csv = await exportAuditEventsForUser(auditor, {
      applicationId,
      page: 1,
      pageSize: 25,
    })

    assert.match(csv, /^eventTime,receivedAt,application/)
    assert.match(csv, /AUDITTEST/)
    assert.equal(
      await AuditEvent.countDocuments({
        applicationId,
        action: 'EXPORT',
        'actor.id': auditor.id,
      }),
      1,
    )

    await assert.rejects(
      () =>
        exportAuditEventsForUser(outsider, {
          applicationId,
          page: 1,
          pageSize: 25,
        }),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 403,
    )
  })

  it('rejects an export that matches more than 1000 events', async () => {
    const now = new Date()
    await AuditEvent.insertMany(
      Array.from({ length: 1001 }, (_, index) => ({
        eventId: `evt-export-limit-${index}`,
        applicationId,
        environmentId,
        actor: { id: 'export-limit', type: 'USER' },
        action: 'UPDATE',
        category: 'DATA_CHANGE',
        entity: { type: 'CUSTOMER', id: `customer-${index}` },
        summary: 'Export limit event',
        changes: {},
        context: {},
        eventTime: now,
        receivedAt: now,
      })),
    )

    await assert.rejects(
      () =>
        exportAuditEventsForUser(auditor, {
          applicationId,
          actorId: 'export-limit',
          page: 1,
          pageSize: 25,
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 400 &&
        error.message ===
          'Narrow your filters to export 1000 or fewer audit events.',
    )
  })

  it('prefixes spreadsheet formulas in CSV export cells', async () => {
    await ingestAuditEventForCredential(credential, {
      ...validEvent('evt-csv'),
      summary: '=HYPERLINK("http://example.com")',
    })

    const csv = await exportAuditEventsForUser(auditor, {
      applicationId,
      actorId: 'user-101',
      page: 1,
      pageSize: 25,
    })

    assert.match(csv, /'=HYPERLINK\(""http:\/\/example.com""\)/)
  })
})

function validEvent(eventId: string) {
  return {
    eventId,
    environment: 'Development',
    eventTime: '2026-12-12T10:25:30.000Z',
    actor: { id: 'user-101', type: 'USER' as const },
    action: 'UPDATE',
    category: 'DATA_CHANGE' as const,
    entity: { type: 'CUSTOMER', id: 'customer-501' },
    summary: 'Customer contact details updated',
    changes: {
      email: { before: 'old@example.com', after: 'new@example.com' },
    },
    context: { requestId: 'req-abc-123', sourceIp: '192.0.2.10' },
  }
}

function toPublicUser(user: {
  _id: unknown
  name: string
  email: string
  role: PublicUser['role']
  status: PublicUser['status']
}): PublicUser {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
  }
}
