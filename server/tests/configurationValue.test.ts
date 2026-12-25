import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { HttpError } from '../src/http/errors.js'
import {
  normalizeChangeReason,
  parseConfigurationKey,
  parseConfigurationValue,
} from '../src/services/configurationValue.js'

describe('configuration validation', () => {
  it('accepts an uppercase key with underscores', () => {
    assert.equal(parseConfigurationKey(' SUPPORT_EMAIL '), 'SUPPORT_EMAIL')
  })

  it('rejects a key that is not uppercase', () => {
    assert.throws(
      () => parseConfigurationKey('support_email'),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 400 &&
        error.message.includes('uppercase key'),
    )
  })

  it('rejects an empty secret value', () => {
    assert.throws(
      () => parseConfigurationValue('secret', '   '),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 400,
    )
  })

  it('rejects a JSON null value', () => {
    assert.throws(
      () => parseConfigurationValue('json', null),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 400 &&
        error.message === 'Enter a JSON value.',
    )
  })

  it('rejects an invalid number without changing the caller value', () => {
    const submittedValue = '12'

    assert.throws(
      () => parseConfigurationValue('number', submittedValue),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 400,
    )
    assert.equal(submittedValue, '12')
  })

  it('defaults an empty change reason', () => {
    assert.equal(normalizeChangeReason('  ', 'Initial publish'), 'Initial publish')
    assert.equal(normalizeChangeReason('Rotate token', 'Initial publish'), 'Rotate token')
  })
})
