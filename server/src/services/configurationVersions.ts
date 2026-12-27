import type { Types } from 'mongoose'
import { configurationVersionRepository } from '../repositories/configurationVersionRepository.js'

export type ConfigurationVersionInput = {
  configurationId: Types.ObjectId | string
  version: number
  value: unknown
  changeReason: string
  createdBy: string
}

export class ConfigurationVersionService {
  async recordConfigurationVersion(
    input: ConfigurationVersionInput,
  ): Promise<void> {
    await configurationVersionRepository.create(input)
  }
}

export const configurationVersionService = new ConfigurationVersionService()

export function recordConfigurationVersion(
  input: ConfigurationVersionInput,
): Promise<void> {
  return configurationVersionService.recordConfigurationVersion(input)
}
