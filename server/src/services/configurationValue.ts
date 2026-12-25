import { HttpError } from '../http/errors.js'
import type {
  ConfigurationDataType,
  ConfigurationValue,
} from '../models/configuration.js'

const configurationKeyPattern = /^[A-Z][A-Z0-9_]*$/

export function parseConfigurationKey(key: string): string {
  const normalizedKey = key.trim()
  if (!configurationKeyPattern.test(normalizedKey)) {
    throw new HttpError(
      400,
      'Use an uppercase key with letters, numbers, and underscores.',
    )
  }

  return normalizedKey
}

export function parseConfigurationValue(
  dataType: ConfigurationDataType,
  value: unknown,
): ConfigurationValue {
  if (dataType === 'string' || dataType === 'secret') {
    return parseStringValue(value, dataType)
  }

  if (dataType === 'number') {
    return parseNumberValue(value)
  }

  if (dataType === 'boolean') {
    return parseBooleanValue(value)
  }

  return parseJsonValue(value)
}

export function normalizeChangeReason(
  changeReason: string | undefined,
  fallback: string,
): string {
  const trimmedReason = changeReason?.trim() ?? ''
  return trimmedReason.length > 0 ? trimmedReason : fallback
}

function parseStringValue(
  value: unknown,
  dataType: 'string' | 'secret',
): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HttpError(
      400,
      dataType === 'secret'
        ? 'Enter a secret value.'
        : 'Enter a string value.',
    )
  }

  return value
}

function parseNumberValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new HttpError(400, 'Enter a numeric value.')
  }

  return value
}

function parseBooleanValue(value: unknown): boolean {
  if (typeof value !== 'boolean') {
    throw new HttpError(400, 'Enter true or false.')
  }

  return value
}

function parseJsonValue(value: unknown): unknown {
  if (value === undefined || value === null) {
    throw new HttpError(400, 'Enter a JSON value.')
  }

  try {
    return JSON.parse(JSON.stringify(value)) as unknown
  } catch {
    throw new HttpError(400, 'Enter a valid JSON value.')
  }
}
