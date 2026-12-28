import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { passwordResetTokenIssuer } from '../src/auth/passwordResetToken.js'
import { Application } from '../src/models/application.js'
import { AuditEvent } from '../src/models/auditEvent.js'
import { Environment } from '../src/models/environment.js'
import { Membership } from '../src/models/membership.js'
import { toPublicUser, User, type PublicUser } from '../src/models/user.js'
import { auditEventRepository } from '../src/repositories/auditEventRepository.js'
import { createConfigurationGroup } from '../src/services/configurationGroups.js'
import {
  createShareGrantForUser,
  updateShareGrantStatusForUser,
} from '../src/services/configurationShareGrants.js'
import {
  createEnvironmentConfiguration,
  rollbackConfigurationForUser,
  updateConfigurationForUser,
} from '../src/services/configurations.js'
import { credentialService } from '../src/services/credentialService.js'
import { PasswordResetToken } from '../src/models/passwordResetToken.js'
import { passwordResetService } from '../src/services/passwordResetService.js'

const testDatabaseUri = 'mongodb://127.0.0.1:27017/cms-audit-recorder-test'

describe('CMS audit recorder', () => {
  let admin: PublicUser
  let applicationId = ''
  let targetApplicationId = ''
  let environmentId = ''
  let groupId = ''

  before(async () => {
    await mongoose.connect(testDatabaseUri)
    await mongoose.connection.dropDatabase()

    const adminUser = await User.create({
      name: 'Admin',
      email: 'admin-recorder-test@example.com',
      passwordHash: 'hash',
      role: 'application_admin',
      status: 'active',
    })
    admin = toPublicUser(adminUser)

    const application = await Application.create({
      appCode: 'RECORDER',
      name: 'Recorder Test',
      description: 'Audit recorder application',
      status: 'active',
      createdBy: adminUser._id,
    })
    const targetApplication = await Application.create({
      appCode: 'TARGET',
      name: 'Target Test',
      description: 'Share target application',
      status: 'active',
      createdBy: adminUser._id,
    })
    applicationId = String(application._id)
    targetApplicationId = String(targetApplication._id)

    await Membership.create({
      userId: adminUser._id,
      applicationId: application._id,
      role: 'application_admin',
      createdBy: adminUser._id,
    })

    const environment = await Environment.create({
      applicationId: application._id,
      name: 'Development',
      status: 'active',
    })
    environmentId = String(environment._id)

    const group = await createConfigurationGroup(applicationId, {
      name: 'Operations',
    })
    groupId = group.id
  })

  after(async () => {
    await mongoose.disconnect()
  })

  it('records configuration publish, update, and rollback without secret values', async () => {
    const created = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'API_TOKEN',
        dataType: 'secret',
        value: 'live-secret',
      },
    )
    await updateConfigurationForUser(admin, created.id, {
      value: 'rotated-secret',
    })
    await rollbackConfigurationForUser(admin, created.id, 1, 'Restore original')

    const events = await AuditEvent.find({
      applicationId,
      'entity.id': created.id,
    }).sort({ receivedAt: 1 })
    const serialized = JSON.stringify(events)

    assert.deepEqual(
      events.map((event) => event.action),
      ['CREATE', 'UPDATE', 'ROLLBACK'],
    )
    assert.equal(serialized.includes('live-secret'), false)
    assert.equal(serialized.includes('rotated-secret'), false)
  })

  it('records credential issue, rotate, and revoke without the secret', async () => {
    const issued = await credentialService.issue(
      applicationId,
      { environmentIds: [environmentId] },
      admin.id,
    )
    const rotated = await credentialService.rotate(
      applicationId,
      issued.credential.id,
      admin.id,
    )
    await credentialService.revoke(
      applicationId,
      issued.credential.id,
      admin.id,
    )

    const events = await AuditEvent.find({
      applicationId,
      'entity.id': issued.credential.id,
    }).sort({ receivedAt: 1 })
    const serialized = JSON.stringify(events)

    assert.deepEqual(
      events.map((event) => event.action),
      ['ISSUE', 'ROTATE', 'REVOKE'],
    )
    assert.equal(serialized.includes(issued.secret), false)
    assert.equal(serialized.includes(rotated.secret), false)
  })

  it('still returns a rotated secret when the audit write fails', async () => {
    const originalCreate = auditEventRepository.create.bind(auditEventRepository)
    auditEventRepository.create = async () => {
      throw new Error('audit write failed')
    }

    try {
      const issued = await credentialService.issue(
        applicationId,
        { environmentIds: [environmentId] },
        admin.id,
      )
      const rotated = await credentialService.rotate(
        applicationId,
        issued.credential.id,
        admin.id,
      )

      assert.ok(issued.secret)
      assert.ok(rotated.secret)
      assert.notEqual(rotated.secret, issued.secret)
    } finally {
      auditEventRepository.create = originalCreate
    }
  })

  it('records share-grant create and status change', async () => {
    const grant = await createShareGrantForUser(admin, applicationId, {
      targetApplicationId,
      environmentId,
      groupId,
    })
    await updateShareGrantStatusForUser(
      admin,
      applicationId,
      grant.id,
      'inactive',
    )

    const events = await AuditEvent.find({
      applicationId,
      'entity.id': grant.id,
    }).sort({ receivedAt: 1 })

    assert.deepEqual(
      events.map((event) => event.action),
      ['CREATE', 'UPDATE'],
    )
    const statusChange = events[1]?.changes.status as
      | { after?: unknown }
      | undefined
    assert.equal(statusChange?.after, 'inactive')
  })

  it('records password reset completion without the password', async () => {
    const rawToken = passwordResetTokenIssuer.create()
    await PasswordResetToken.create({
      userId: admin.id,
      tokenHash: passwordResetTokenIssuer.hash(rawToken),
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    })

    await passwordResetService.resetPassword({
      token: rawToken,
      password: 'new-password',
    })

    const event = await AuditEvent.findOne({
      action: 'PASSWORD_RESET',
      'entity.id': admin.id,
    })
    assert.equal(event?.applicationId ? String(event.applicationId) : '', applicationId)
    assert.equal(JSON.stringify(event).includes('new-password'), false)
  })
})
