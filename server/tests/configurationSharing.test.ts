import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { grantScopeKey } from '../src/models/configurationShareGrant.js'
import { mergeSharedSnapshots } from '../src/services/configurationShareGrants.js'
import { toPublicConfigurationVersion } from '../src/models/configurationVersion.js'
import type { ConfigurationVersionDocument } from '../src/models/configurationVersion.js'

describe('share grant scope', () => {
  it('builds the same canonical key for the same selected keys', () => {
    assert.equal(
      grantScopeKey(null, ['b', 'a']),
      grantScopeKey(null, ['a', 'b']),
    )
    assert.equal(grantScopeKey('group-1', []), 'group:group-1')
  })
})

describe('shared configuration snapshots', () => {
  it('merges grants from the same source application without duplicating keys', () => {
    const merged = mergeSharedSnapshots([
      {
        application: 'billing',
        revision: 2,
        groups: [{ id: 'group-1', name: 'General' }],
        configurations: [
          {
            key: 'SUPPORT_EMAIL',
            groupId: 'group-1',
            dataType: 'string',
            currentValue: 'help@example.com',
          },
        ],
      },
      {
        application: 'billing',
        revision: 4,
        groups: [{ id: 'group-1', name: 'General' }],
        configurations: [
          {
            key: 'SUPPORT_EMAIL',
            groupId: 'group-1',
            dataType: 'string',
            currentValue: 'help@example.com',
          },
          {
            key: 'RETRY_LIMIT',
            groupId: 'group-1',
            dataType: 'number',
            currentValue: 3,
          },
        ],
      },
    ])

    assert.equal(merged.length, 1)
    assert.equal(merged[0]?.revision, 4)
    assert.equal(merged[0]?.configurations.length, 2)
  })
})

describe('version history presentation', () => {
  it('masks a secret version value', () => {
    const presented = toPublicConfigurationVersion(
      {
        _id: 'version-1',
        configurationId: 'config-1',
        version: 1,
        value: 'live-secret',
        changeReason: 'Initial publish',
        createdBy: 'user-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      } as unknown as ConfigurationVersionDocument,
      'Admin',
      true,
    )

    assert.equal(presented.value, null)
    assert.equal(presented.createdByName, 'Admin')
  })
})
