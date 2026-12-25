import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  decryptConfigurationSecret,
  encryptConfigurationSecret,
} from '../src/auth/configurationEncryption.js'
import { HttpError } from '../src/http/errors.js'
import {
  toPublicConfiguration,
  type ConfigurationDocument,
} from '../src/models/configuration.js'
import { membershipCanWrite } from '../src/services/applicationAccess.js'
import { assertConfigurationCanBeUpdated } from '../src/services/configurations.js'
import {
  machineConfigurationKey,
  presentMachineConfigurations,
} from '../src/services/machineConfigurations.js'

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

describe('configuration roles', () => {
  it('allows only an application admin to write configurations', () => {
    assert.equal(membershipCanWrite('application_admin'), true)
    assert.equal(membershipCanWrite('developer'), false)
    assert.equal(membershipCanWrite('auditor'), false)
  })
})

describe('secret encryption', () => {
  it('stores ciphertext and restores the original secret', () => {
    const encrypted = encryptConfigurationSecret('live-secret')

    assert.notEqual(encrypted, 'live-secret')
    assert.equal(decryptConfigurationSecret(encrypted), 'live-secret')
    assert.equal(decryptConfigurationSecret('legacy-plain'), 'legacy-plain')
  })
})

describe('machine configuration retrieval', () => {
  it('returns empty maps instead of null when no keys exist', () => {
    const snapshot = presentMachineConfigurations(
      [{ id: 'group-1', name: 'Authentication' }],
      [],
      0,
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
          dataType: 'string',
          currentValue: 'help@example.com',
        },
        {
          key: 'LEGACY_KEY',
          groupId: 'inactive-group',
          dataType: 'string',
          currentValue: 'hidden',
        },
      ],
      4,
    )

    assert.deepEqual(snapshot.configurations, {
      'Authentication.SUPPORT_EMAIL': 'help@example.com',
    })
    assert.equal(snapshot.version, 4)
  })

  it('keeps the same key from two groups without overwriting', () => {
    const snapshot = presentMachineConfigurations(
      [
        { id: 'group-1', name: 'Authentication' },
        { id: 'group-2', name: 'Billing' },
      ],
      [
        {
          key: 'API_KEY',
          groupId: 'group-1',
          dataType: 'string',
          currentValue: 'auth-key',
        },
        {
          key: 'API_KEY',
          groupId: 'group-2',
          dataType: 'string',
          currentValue: 'billing-key',
        },
      ],
      3,
    )

    assert.equal(
      snapshot.configurations[machineConfigurationKey('Authentication', 'API_KEY')],
      'auth-key',
    )
    assert.equal(
      snapshot.configurations[machineConfigurationKey('Billing', 'API_KEY')],
      'billing-key',
    )
    assert.equal(snapshot.groups.Authentication.API_KEY, 'auth-key')
    assert.equal(snapshot.groups.Billing.API_KEY, 'billing-key')
  })

  it('returns secret values to an authorized application retrieval', () => {
    const snapshot = presentMachineConfigurations(
      [{ id: 'group-1', name: 'Authentication' }],
      [
        {
          key: 'API_TOKEN',
          groupId: 'group-1',
          dataType: 'secret',
          currentValue: 'live-secret',
        },
      ],
      1,
    )

    assert.equal(snapshot.configurations['Authentication.API_TOKEN'], 'live-secret')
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
