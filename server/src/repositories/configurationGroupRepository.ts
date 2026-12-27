import { ConfigurationGroup } from '../models/configurationGroup.js'
import type { DocumentId } from './ids.js'

export class ConfigurationGroupRepository {
  findByApplication(applicationId: DocumentId) {
    return ConfigurationGroup.find({ applicationId }).sort({ name: 1 })
  }

  findUnsortedByApplication(applicationId: DocumentId) {
    return ConfigurationGroup.find({ applicationId })
  }

  findActiveByApplication(applicationId: DocumentId) {
    return ConfigurationGroup.find({
      applicationId,
      status: 'active',
    })
  }

  findActiveSortedByApplication(applicationId: DocumentId) {
    return ConfigurationGroup.find({
      applicationId,
      status: 'active',
    }).sort({ name: 1 })
  }

  findOneForApplication(applicationId: DocumentId, groupId: DocumentId) {
    return ConfigurationGroup.findOne({ _id: groupId, applicationId })
  }

  findActiveOneForApplication(applicationId: DocumentId, groupId: DocumentId) {
    return ConfigurationGroup.findOne({
      _id: groupId,
      applicationId,
      status: 'active',
    })
  }

  create(input: {
    applicationId: DocumentId
    name: string
    description: string
    status: 'active'
  }) {
    return ConfigurationGroup.create(input)
  }
}

export const configurationGroupRepository = new ConfigurationGroupRepository()
