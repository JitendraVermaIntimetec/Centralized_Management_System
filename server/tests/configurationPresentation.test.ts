import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { HttpError } from '../src/http/errors.js'
import {
  toPublicConfiguration,
  type ConfigurationDocument,
} from '../src/models/configuration.js'
import { assertConfigurationCanBeUpdated } from '../src/services/configurations.js'
import { presentMachineConfigurations } from '../src/services/machineConfigurations.js'

describe('portal configuration presentation', () => {
  it('masks a secret value in ordinary responses', () => {
    const presented = toPublicConfiguration(
      configurationDocument({
        isSecret: true,
        dataType: 'secret',
        currentValue: 'live-secret',
      }),
      'Authentication',
      false,
    )

    assert.equal(presented.value, null)
    assert.equal(presented.isSecret, true)
  })

  it('returns an empty list payload shape rather than null values for missing groups', () => {
    const presented = toPublicConfiguration(
      configurationDocument({ groupId: 'missing-group' }),
      '',
      false,
    )

    assert.equal(presented.groupName, '')
    assert.equal(presented.key, 'SUPPORT_EMAIL')
  })
})

describe('configuration updates', () => {
  it('rejects a value change on an inactive configuration', () => {
    assert.throws(
      () => assertConfigurationCanBeUpdated('inactive'),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 409 &&
        error.message === 'An inactive configuration cannot be updated.',
    )
  })
})

describe('machine configuration retrieval', () => {
  it('returns empty maps instead of null when no keys exist', () => {
    const snapshot = presentMachineConfigurations(
      [{ id: 'group-1', name: 'Authentication' }],
      [],
    )

    assert.deepEqual(snapshot.configurations, {})
    assert.deepEqual(snapshot.groups, { Authentication: {} })
    assert.equal(snapshot.version, 0)
  })

  it('includes only keys that belong to an active group', () => {
    const snapshot = presentMachineConfigurations(
      [{ id: 'group-1', name: 'Authentication' }],
      [
        {
          key: 'SUPPORT_EMAIL',
          groupId: 'group-1',
          currentValue: 'help@example.com',
          currentVersion: 2,
        },
        {
          key: 'LEGACY_KEY',
          groupId: 'inactive-group',
          currentValue: 'hidden',
          currentVersion: 9,
        },
      ],
    )

    assert.deepEqual(snapshot.configurations, {
      SUPPORT_EMAIL: 'help@example.com',
    })
    assert.equal(snapshot.version, 2)
  })

  it('returns secret values to an authorized application retrieval', () => {
    const snapshot = presentMachineConfigurations(
      [{ id: 'group-1', name: 'Authentication' }],
      [
        {
          key: 'API_TOKEN',
          groupId: 'group-1',
          currentValue: 'live-secret',
          currentVersion: 1,
        },
      ],
    )

    assert.equal(snapshot.configurations.API_TOKEN, 'live-secret')
  })
})

function configurationDocument(
  overrides: Partial<ConfigurationDocument> = {},
): ConfigurationDocument {
  return {
    _id: 'configuration-1',
    applicationId: 'application-1',
    environmentId: 'environment-1',
    groupId: 'group-1',
    key: 'SUPPORT_EMAIL',
    dataType: 'string',
    isSecret: false,
    description: '',
    status: 'active',
    currentValue: 'help@example.com',
    currentVersion: 1,
    createdBy: 'user-1',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  } as ConfigurationDocument
}
