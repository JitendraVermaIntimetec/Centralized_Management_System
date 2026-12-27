import { ConfigurationVersion } from '../models/configurationVersion.js'
import type { DocumentId } from './ids.js'

export class ConfigurationVersionRepository {
  create(input: {
    configurationId: DocumentId
    version: number
    value: unknown
    changeReason: string
    createdBy: string
  }) {
    return ConfigurationVersion.create(input)
  }

  findByConfiguration(configurationId: DocumentId) {
    return ConfigurationVersion.find({ configurationId }).sort({ version: -1 })
  }

  findOne(configurationId: DocumentId, version: number) {
    return ConfigurationVersion.findOne({ configurationId, version })
  }

  find(filter: Record<string, unknown>) {
    return ConfigurationVersion.find(filter)
  }
}

export const configurationVersionRepository =
  new ConfigurationVersionRepository()
