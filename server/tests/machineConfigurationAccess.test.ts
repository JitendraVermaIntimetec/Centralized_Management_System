import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { hashApiSecret } from '../src/auth/apiSecret.js'
import { HttpError } from '../src/http/errors.js'
import type { AuthenticatedCredential } from '../src/middleware/requireApplicationCredential.js'
import {
  assertCredentialCanReadApplication,
  assertCredentialCanReadEnvironment,
} from '../src/services/machineConfigurations.js'

const billingCredential: AuthenticatedCredential = {
  id: 'credential-1',
  applicationId: 'billing-app',
  environmentIds: ['billing-dev'],
  scopes: ['configurations:read'],
}

describe('application credential hashing', () => {
  it('stores a digest rather than the original secret', () => {
    const secret = 'cms_example-secret'
    const digest = hashApiSecret(secret)

    assert.notEqual(digest, secret)
    assert.equal(digest, hashApiSecret(secret))
    assert.equal(digest.length, 64)
  })
})

describe('machine configuration isolation', () => {
  it('rejects a credential that belongs to another application', () => {
    assert.throws(
      () =>
        assertCredentialCanReadApplication(billingCredential, {
          _id: 'orders-app',
          appCode: 'orders',
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 403 &&
        error.message === 'This credential cannot read that application.',
    )
  })

  it('rejects a missing application with the same forbidden response', () => {
    assert.throws(
      () => assertCredentialCanReadApplication(billingCredential, null),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 403,
    )
  })

  it('rejects a development credential reading production', () => {
    assert.throws(
      () =>
        assertCredentialCanReadEnvironment(billingCredential, {
          _id: 'billing-prod',
          name: 'production',
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 403 &&
        error.message === 'This credential cannot read that environment.',
    )
  })

  it('allows a credential to read its own environment', () => {
    assert.doesNotThrow(() =>
      assertCredentialCanReadEnvironment(billingCredential, {
        _id: 'billing-dev',
        name: 'development',
      }),
    )
  })
})
