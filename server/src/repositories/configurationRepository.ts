import {
  Configuration,
  type ConfigurationDataType,
} from '../models/configuration.js'
import type { DocumentId } from './ids.js'

export class ConfigurationRepository {
  findByEnvironment(applicationId: string, environmentId: DocumentId) {
    return Configuration.find({
      applicationId,
      environmentId,
    }).sort({ key: 1 })
  }

  findById(configurationId: string) {
    return Configuration.findById(configurationId)
  }

  find(filter: Record<string, unknown>) {
    return Configuration.find(filter)
  }

  findSortedByCreatedAt(filter: Record<string, unknown>) {
    return Configuration.find(filter).sort({ createdAt: 1 })
  }

  findKeys(filter: Record<string, unknown>) {
    return Configuration.find(filter).select('_id key')
  }

  findByIds(configurationIds: string[]) {
    return Configuration.find({ _id: { $in: configurationIds } })
  }

  findActiveForMachineRead(input: {
    applicationId: DocumentId
    environmentId: DocumentId
    groupIds: DocumentId[]
  }) {
    return Configuration.find({
      applicationId: input.applicationId,
      environmentId: input.environmentId,
      groupId: { $in: input.groupIds },
      status: 'active',
    }).sort({ key: 1 })
  }

  create(input: {
    applicationId: string
    environmentId: DocumentId
    groupId: DocumentId
    key: string
    dataType: ConfigurationDataType
    isSecret: boolean
    description: string
    status: 'active'
    currentValue: unknown
    currentVersion: number
    createdBy: string
  }) {
    return Configuration.create(input)
  }

  deleteById(configurationId: DocumentId) {
    return Configuration.deleteOne({ _id: configurationId })
  }

  findOneAndUpdateCurrentValue(input: {
    configurationId: DocumentId
    currentVersion: number
    storedValue: unknown
    nextVersion: number
    description?: string
  }) {
    return Configuration.findOneAndUpdate(
      {
        _id: input.configurationId,
        currentVersion: input.currentVersion,
        status: 'active',
      },
      {
        $set: {
          currentValue: input.storedValue,
          currentVersion: input.nextVersion,
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
        },
      },
      { returnDocument: 'after' },
    )
  }

  restorePreviousValue(input: {
    configurationId: DocumentId
    currentVersion: number
    previousValue: unknown
    previousVersion: number
  }) {
    return Configuration.updateOne(
      {
        _id: input.configurationId,
        currentVersion: input.currentVersion,
      },
      {
        $set: {
          currentValue: input.previousValue,
          currentVersion: input.previousVersion,
        },
      },
    )
  }
}

export const configurationRepository = new ConfigurationRepository()
