import { HttpError } from '../http/errors.js'
import type {
  ConfigurationDataType,
  ConfigurationValue,
} from '../models/configuration.js'

const configurationKeyPattern = /^[A-Z][A-Z0-9_]*$/

export class ConfigurationValueParser {
  parseKey(key: string): string {
    const normalizedKey = key.trim()
    if (!configurationKeyPattern.test(normalizedKey)) {
      throw new HttpError(
        400,
        'Use an uppercase key with letters, numbers, and underscores.',
      )
    }

    return normalizedKey
  }

  parseValue(
    dataType: ConfigurationDataType,
    value: unknown,
  ): ConfigurationValue {
    if (dataType === 'string' || dataType === 'secret') {
      return this.parseStringValue(value, dataType)
    }

    if (dataType === 'number') {
      return this.parseNumberValue(value)
    }

    if (dataType === 'boolean') {
      return this.parseBooleanValue(value)
    }

    return this.parseJsonValue(value)
  }

  normalizeChangeReason(
    changeReason: string | undefined,
    fallback: string,
  ): string {
    const trimmedReason = changeReason?.trim() ?? ''
    return trimmedReason.length > 0 ? trimmedReason : fallback
  }

  private parseStringValue(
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

  private parseNumberValue(value: unknown): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new HttpError(400, 'Enter a numeric value.')
    }

    return value
  }

  private parseBooleanValue(value: unknown): boolean {
    if (typeof value !== 'boolean') {
      throw new HttpError(400, 'Enter true or false.')
    }

    return value
  }

  private parseJsonValue(value: unknown): unknown {
    if (value === undefined || value === null) {
      throw new HttpError(400, 'Enter a JSON value.')
    }

    try {
      return JSON.parse(JSON.stringify(value)) as unknown
    } catch {
      throw new HttpError(400, 'Enter a valid JSON value.')
    }
  }
}

export const configurationValueParser = new ConfigurationValueParser()

export function parseConfigurationKey(key: string): string {
  return configurationValueParser.parseKey(key)
}

export function parseConfigurationValue(
  dataType: ConfigurationDataType,
  value: unknown,
): ConfigurationValue {
  return configurationValueParser.parseValue(dataType, value)
}

export function normalizeChangeReason(
  changeReason: string | undefined,
  fallback: string,
): string {
  return configurationValueParser.normalizeChangeReason(changeReason, fallback)
}
