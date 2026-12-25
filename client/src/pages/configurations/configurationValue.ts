import { readApiError } from '../../api/client'
import type {
  ConfigurationDataType,
  ConfigurationValue,
} from '../../api/configurations'

export function readClientError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message && !isApiFailure(error)) {
    return error.message
  }

  return readApiError(error, fallback)
}

function isApiFailure(error: Error): boolean {
  return 'isAxiosError' in error
}

export function readConfigurationValue(
  dataType: ConfigurationDataType,
  rawValue: string,
): ConfigurationValue {
  if (dataType === 'string' || dataType === 'secret') {
    return rawValue
  }

  if (dataType === 'number') {
    if (rawValue.trim() === '') {
      throw new Error('Enter a numeric value.')
    }

    const parsed = Number(rawValue)
    if (!Number.isFinite(parsed)) {
      throw new Error('Enter a numeric value.')
    }
    return parsed
  }

  if (dataType === 'boolean') {
    if (rawValue !== 'true' && rawValue !== 'false') {
      throw new Error('Select true or false.')
    }
    return rawValue === 'true'
  }

  try {
    return JSON.parse(rawValue) as unknown
  } catch {
    throw new Error('Enter a valid JSON value.')
  }
}

export function formatConfigurationValue(
  dataType: ConfigurationDataType,
  value: ConfigurationValue | null,
  isSecret: boolean,
): string {
  if (isSecret) {
    return '••••••••'
  }

  if (value === null) {
    return ''
  }

  if (dataType === 'json') {
    return JSON.stringify(value)
  }

  return String(value)
}
