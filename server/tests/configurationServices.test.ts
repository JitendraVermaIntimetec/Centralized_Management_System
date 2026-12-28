import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { decryptConfigurationSecret } from '../src/auth/configurationEncryption.js'
import { HttpError } from '../src/http/errors.js'
import { Application } from '../src/models/application.js'
import { AuditEvent } from '../src/models/auditEvent.js'
import { Configuration } from '../src/models/configuration.js'
import { ConfigurationVersion } from '../src/models/configurationVersion.js'
import { Environment } from '../src/models/environment.js'
import { Membership } from '../src/models/membership.js'
import { User, type PublicUser } from '../src/models/user.js'
import { loadApplicationAccess } from '../src/services/applicationAccess.js'
import { createConfigurationGroup } from '../src/services/configurationGroups.js'
import {
  createShareGrantForUser,
  loadSharedMachineConfigurations,
  updateShareGrantStatusForUser,
} from '../src/services/configurationShareGrants.js'
import {
  listConfigurationVersionsForUser,
  searchConfigurationHistoryForUser,
} from '../src/services/configurationHistory.js'
import {
  createEnvironmentConfiguration,
  getConfigurationForUser,
  rollbackConfigurationForUser,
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

    const auditEvent = await AuditEvent.findOne({
      action: 'CREATE',
      'entity.id': created.id,
    })
    assert.equal(auditEvent?.category, 'CONFIGURATION')
    assert.equal(JSON.stringify(auditEvent).includes('live-secret'), false)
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

  it('loads one configuration for history and masks secrets', async () => {
    const created = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'HISTORY_TOKEN',
        dataType: 'secret',
        value: 'history-secret',
      },
    )

    const adminView = await getConfigurationForUser(admin, created.id)
    const developerView = await getConfigurationForUser(developer, created.id)

    assert.equal(adminView.configuration.key, 'HISTORY_TOKEN')
    assert.equal(adminView.configuration.value, null)
    assert.equal(adminView.canWrite, true)
    assert.equal(developerView.canWrite, false)
  })

  it('searches application history and masks secret values', async () => {
    const created = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'SEARCH_TOKEN',
        dataType: 'secret',
        value: 'search-secret',
      },
    )
    await updateConfigurationForUser(admin, created.id, {
      value: 'search-secret-2',
      changeReason: 'Rotated search token',
    })

    const byKey = await searchConfigurationHistoryForUser(developer, {
      applicationId,
      environmentId,
      groupId,
      q: 'SEARCH_TOKEN',
    })
    const byReason = await searchConfigurationHistoryForUser(admin, {
      applicationId,
      q: 'Rotated search token',
    })

    assert.equal(byKey.results.length, 1)
    assert.equal(byKey.results[0]?.key, 'SEARCH_TOKEN')
    assert.equal(byKey.results[0]?.value, null)
    assert.equal(byKey.results[0]?.version, 2)
    assert.equal(byReason.results.length, 1)
    assert.equal(byReason.results[0]?.key, 'SEARCH_TOKEN')
    assert.equal(byReason.results[0]?.version, 2)

    const hiddenApplication = await Application.create({
      appCode: 'HIDDENAPP',
      name: 'Hidden Application',
      description: 'Not assigned to the developer',
      status: 'active',
      createdBy: admin.id,
    })

    await assert.rejects(
      () =>
        searchConfigurationHistoryForUser(developer, {
          applicationId: String(hiddenApplication._id),
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 403 &&
        error.message === 'You do not have access to this application.',
    )
  })

  it('lists version history with secrets masked and rolls back as a new version', async () => {
    const created = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'SESSION_TIMEOUT',
        dataType: 'number',
        value: 15,
      },
    )
    await updateConfigurationForUser(admin, created.id, { value: 30 })

    const history = await listConfigurationVersionsForUser(developer, created.id)
    assert.equal(history.length, 2)
    assert.equal(history[0]?.version, 2)
    assert.equal(history[0]?.value, 30)

    const restored = await rollbackConfigurationForUser(
      admin,
      created.id,
      1,
      undefined,
    )
    const versions = await ConfigurationVersion.find({
      configurationId: created.id,
    }).sort({ version: 1 })

    assert.equal(restored.version, 3)
    assert.equal(restored.value, 15)
    assert.equal(versions.length, 3)
    assert.equal(versions[0]?.value, 15)
    assert.equal(versions[2]?.changeReason, 'Rolled back to version 1')

    await assert.rejects(
      () => rollbackConfigurationForUser(developer, created.id, 1, undefined),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 403,
    )
  })

  it('returns shared keys only after an active grant', async () => {
    const sourceKey = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'SUPPORT_EMAIL',
        dataType: 'string',
        value: 'help@example.com',
      },
    )
    const targetApplication = await Application.create({
      appCode: 'TARGETAPP',
      name: 'Target Application',
      description: 'Receives shared configuration',
      status: 'active',
      createdBy: admin.id,
    })
    await Environment.create({
      applicationId: targetApplication._id,
      name: 'development',
      status: 'active',
    })

    const beforeGrant = await loadSharedMachineConfigurations(
      String(targetApplication._id),
      'development',
    )
    assert.equal(beforeGrant.length, 0)

    const grant = await createShareGrantForUser(admin, applicationId, {
      targetApplicationId: String(targetApplication._id),
      environmentId,
      configurationIds: [sourceKey.id],
    })
    const afterGrant = await loadSharedMachineConfigurations(
      String(targetApplication._id),
      'development',
    )

    assert.equal(afterGrant.length, 1)
    assert.equal(afterGrant[0]?.application, 'CFGTEST')
    assert.equal(afterGrant[0]?.configurations[0]?.key, 'SUPPORT_EMAIL')

    await updateShareGrantStatusForUser(
      admin,
      applicationId,
      grant.id,
      'inactive',
    )
    const afterRevoke = await loadSharedMachineConfigurations(
      String(targetApplication._id),
      'development',
    )
    assert.equal(afterRevoke.length, 0)
  })

  it('bumps the target snapshot revision when shared data or grants change', async () => {
    const sourceKey = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'SHARED_REVISION',
        dataType: 'string',
        value: 'one',
      },
    )
    const targetApplication = await Application.create({
      appCode: 'REVTARGET',
      name: 'Revision Target',
      description: 'Tracks shared snapshot versions',
      status: 'active',
      createdBy: admin.id,
    })
    const targetEnvironment = await Environment.create({
      applicationId: targetApplication._id,
      name: 'development',
      status: 'active',
      configurationRevision: 10,
    })

    const grant = await createShareGrantForUser(admin, applicationId, {
      targetApplicationId: String(targetApplication._id),
      environmentId,
      configurationIds: [sourceKey.id],
    })
    const afterGrant = await Environment.findById(targetEnvironment._id)
    assert.equal(afterGrant?.configurationRevision, 11)

    await updateConfigurationForUser(admin, sourceKey.id, { value: 'two' })
    const afterPublish = await Environment.findById(targetEnvironment._id)
    assert.equal(afterPublish?.configurationRevision, 12)

    await updateShareGrantStatusForUser(
      admin,
      applicationId,
      grant.id,
      'inactive',
    )
    const afterRevoke = await Environment.findById(targetEnvironment._id)
    assert.equal(afterRevoke?.configurationRevision, 13)
  })

  it('rejects reactivating a grant that duplicates an active grant', async () => {
    const sourceKey = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'GRANT_SCOPE',
        dataType: 'string',
        value: 'shared',
      },
    )
    const targetApplication = await Application.create({
      appCode: 'GRANTTARGET',
      name: 'Grant Target',
      description: 'Receives one active grant',
      status: 'active',
      createdBy: admin.id,
    })
    await Environment.create({
      applicationId: targetApplication._id,
      name: 'development',
      status: 'active',
    })

    const firstGrant = await createShareGrantForUser(admin, applicationId, {
      targetApplicationId: String(targetApplication._id),
      environmentId,
      configurationIds: [sourceKey.id],
    })
    await updateShareGrantStatusForUser(
      admin,
      applicationId,
      firstGrant.id,
      'inactive',
    )
    await createShareGrantForUser(admin, applicationId, {
      targetApplicationId: String(targetApplication._id),
      environmentId,
      configurationIds: [sourceKey.id],
    })

    await assert.rejects(
      () =>
        updateShareGrantStatusForUser(
          admin,
          applicationId,
          firstGrant.id,
          'active',
        ),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 409 &&
        error.message === 'This share grant already exists.',
    )
  })

  it('keeps secret keys out of group share grants', async () => {
    await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'GROUP_PUBLIC',
        dataType: 'string',
        value: 'visible',
      },
    )
    await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'GROUP_SECRET',
        dataType: 'secret',
        value: 'hidden',
      },
    )
    const targetApplication = await Application.create({
      appCode: 'GROUPTARGET',
      name: 'Group Target',
      description: 'Receives a group grant',
      status: 'active',
      createdBy: admin.id,
    })
    await Environment.create({
      applicationId: targetApplication._id,
      name: 'development',
      status: 'active',
    })

    await createShareGrantForUser(admin, applicationId, {
      targetApplicationId: String(targetApplication._id),
      environmentId,
      groupId,
    })
    const shared = await loadSharedMachineConfigurations(
      String(targetApplication._id),
      'development',
    )
    const sharedKeys = shared[0]?.configurations.map(
      (configuration) => configuration.key,
    )

    assert.equal(sharedKeys?.includes('GROUP_PUBLIC'), true)
    assert.equal(sharedKeys?.includes('GROUP_SECRET'), false)
  })

  it('returns the matching history version and keeps the newest results', async () => {
    const older = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'OLDER_KEY',
        dataType: 'string',
        value: 'old',
      },
    )
    const newer = await createEnvironmentConfiguration(
      applicationId,
      environmentId,
      admin.id,
      {
        groupId,
        key: 'NEWER_KEY',
        dataType: 'string',
        value: 'new',
      },
    )
    await updateConfigurationForUser(admin, older.id, {
      value: 'old-updated',
      changeReason: 'March update',
    })

    const search = await searchConfigurationHistoryForUser(admin, {
      applicationId,
      q: 'KEY',
    })
    assert.equal(search.results[0]?.key, 'OLDER_KEY')
    assert.equal(search.results[0]?.version, 2)
    assert.equal(search.results[0]?.value, 'old-updated')
    assert.equal(
      search.results.some((result) => result.key === newer.key),
      true,
    )
  })
})
