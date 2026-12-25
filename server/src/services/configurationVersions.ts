import type { Types } from 'mongoose'
import { ConfigurationVersion } from '../models/configurationVersion.js'

export type ConfigurationVersionInput = {
  configurationId: Types.ObjectId | string
  version: number
  value: unknown
  changeReason: string
  createdBy: string
}

export async function recordConfigurationVersion(
  input: ConfigurationVersionInput,
): Promise<void> {
  await ConfigurationVersion.create({
    configurationId: input.configurationId,
    version: input.version,
    value: input.value,
    changeReason: input.changeReason,
    createdBy: input.createdBy,
  })
}
