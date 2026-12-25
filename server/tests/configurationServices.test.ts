import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { decryptConfigurationSecret } from '../src/auth/configurationEncryption.js'
import { HttpError } from '../src/http/errors.js'
import { Application } from '../src/models/application.js'
import { Configuration } from '../src/models/configuration.js'
import { ConfigurationVersion } from '../src/models/configurationVersion.js'
import { Environment } from '../src/models/environment.js'
import { Membership } from '../src/models/membership.js'
import { User, type PublicUser } from '../src/models/user.js'
import { loadApplicationAccess } from '../src/services/applicationAccess.js'
import { createConfigurationGroup } from '../src/services/configurationGroups.js'
import {
  createEnvironmentConfiguration,
  updateConfigurationForUser,
} from '../src/services/configurations.js'

const testDatabaseUri =
  'mongodb://127.0.0.1:27017/cms-configuration-service-test'

describe('configuration create and update services', () => {
  let admin: PublicUser
  let developer: PublicUser
  let applicationId = ''
  let environmentId = ''
  let groupId = ''

  before(async () => {
    await mongoose.connect(testDatabaseUri)
    await mongoose.connection.dropDatabase()

    const adminUser = await User.create({
      name: 'Admin',
      email: 'admin-config-test@example.com',
      passwordHash: 'hash',
      role: 'application_admin',
      status: 'active',
    })
    const developerUser = await User.create({
      name: 'Developer',
      email: 'developer-config-test@example.com',
      passwordHash: 'hash',
      role: 'developer',
      status: 'active',
    })
    admin = {
      id: String(adminUser._id),
      name: adminUser.name,
      email: adminUser.email,
      role: adminUser.role,
      status: adminUser.status,
    }
    developer = {
      id: String(developerUser._id),
      name: developerUser.name,
      email: developerUser.email,
      role: developerUser.role,
      status: developerUser.status,
    }

    const application = await Application.create({
      appCode: 'CFGTEST',
      name: 'Configuration Test',
      description: 'Configuration test application',
      status: 'active',
      createdBy: adminUser._id,
    })
    applicationId = String(application._id)

    await Membership.create({
      userId: adminUser._id,
      applicationId: application._id,
      role: 'application_admin',
      createdBy: adminUser._id,
    })
    await Membership.create({
      userId: developerUser._id,
      applicationId: application._id,
      role: 'developer',
      createdBy: adminUser._id,
    })

    const environment = await Environment.create({
      applicationId: application._id,
      name: 'development',
      status: 'active',
    })
    environmentId = String(environment._id)

    const group = await createConfigurationGroup(applicationId, {
      name: 'Authentication',
    })
    groupId = group.id
  })

  after(async () => {
    await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  })

  it('creates a key with version history and encrypts secrets', async () => {
    const created = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'API_TOKEN',
        dataType: 'secret',
        value: 'live-secret',
        changeReason: '',
      },
    )

    const stored = await Configuration.findById(created.id)
    const versions = await ConfigurationVersion.find({
      configurationId: created.id,
    })
    const environment = await Environment.findById(environmentId)

    assert.equal(created.value, null)
    assert.equal(versions.length, 1)
    assert.equal(versions[0]?.changeReason, 'Initial publish')
    assert.notEqual(stored?.currentValue, 'live-secret')
    assert.equal(
      decryptConfigurationSecret(stored?.currentValue),
      'live-secret',
    )
    assert.equal(environment?.configurationRevision, 1)
  })

  it('rejects a duplicate key in the same group and environment', async () => {
    await assert.rejects(
      () =>
        createEnvironmentConfiguration(applicationId, environmentId, admin.id, {
          groupId,
          key: 'API_TOKEN',
          dataType: 'secret',
          value: 'another-secret',
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 409 &&
        error.message.includes('already exists'),
    )
  })

  it('creates a new version on update and rejects an invalid value', async () => {
    const created = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'RETRY_LIMIT',
        dataType: 'number',
        value: 3,
      },
    )

    const updated = await updateConfigurationForUser(admin, created.id, {
      value: 5,
    })
    const versions = await ConfigurationVersion.find({
      configurationId: created.id,
    }).sort({ version: 1 })

    assert.equal(updated.version, 2)
    assert.equal(updated.value, 5)
    assert.equal(versions.length, 2)
    assert.equal(versions[0]?.value, 3)
    assert.equal(versions[1]?.value, 5)

    await assert.rejects(
      () =>
        updateConfigurationForUser(admin, created.id, {
          value: 'five',
        }),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 400,
    )

    const unchanged = await Configuration.findById(created.id)
    assert.equal(unchanged?.currentValue, 5)
    assert.equal(unchanged?.currentVersion, 2)
  })

  it('lets an application admin write and forbids a developer', async () => {
    const adminAccess = await loadApplicationAccess(admin, applicationId, 'write')
    assert.equal(adminAccess.canWrite, true)

    await assert.rejects(
      () => loadApplicationAccess(developer, applicationId, 'write'),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 403 &&
        error.message ===
          'Only an Application Admin can change configurations.',
    )
  })
})
