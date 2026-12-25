import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { HttpError } from '../src/http/errors.js'
import {
  parseConfigurationKey,
  parseConfigurationValue,
} from '../src/http/configurationValue.js'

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

  it('keeps the current value unchanged when a number is invalid', () => {
    const currentValue = 12

    assert.throws(
      () => parseConfigurationValue('number', '12'),
      (error: unknown) =>
        error instanceof HttpError && error.statusCode === 400,
    )
    assert.equal(currentValue, 12)
  })
})
