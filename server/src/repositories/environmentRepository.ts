import { Environment } from '../models/environment.js'
import type { DocumentId } from './ids.js'

export class EnvironmentRepository {
  findByApplication(applicationId: DocumentId) {
    return Environment.find({ applicationId }).sort({ name: 1 })
  }

  findUnsortedByApplication(applicationId: DocumentId) {
    return Environment.find({ applicationId })
  }

  findById(environmentId: DocumentId) {
    return Environment.findById(environmentId)
  }

  findByIds(environmentIds: DocumentId[]) {
    return Environment.find({ _id: { $in: environmentIds } })
  }

  findOneForApplication(applicationId: DocumentId, environmentId: DocumentId) {
    return Environment.findOne({ _id: environmentId, applicationId })
  }

  findActiveByApplicationAndName(applicationId: DocumentId, name: string) {
    return Environment.findOne({
      applicationId,
      name,
      status: 'active',
    })
  }

  findActiveByApplication(applicationId: DocumentId) {
    return Environment.find({ applicationId, status: 'active' })
  }

  findActiveByIdsForApplication(
    applicationId: DocumentId,
    environmentIds: DocumentId[],
  ) {
    return Environment.find({
      _id: { $in: environmentIds },
      applicationId,
      status: 'active',
    }).sort({ name: 1 })
  }

  findByIdsForApplication(
    applicationId: DocumentId,
    environmentIds: DocumentId[],
  ) {
    return Environment.find({
      _id: { $in: environmentIds },
      applicationId,
    })
  }

  create(input: {
    applicationId: DocumentId
    name: string
    status: 'active'
  }) {
    return Environment.create(input)
  }

  async bumpConfigurationRevision(environmentId: string) {
    await Environment.updateOne(
      { _id: environmentId },
      { $inc: { configurationRevision: 1 } },
    )
  }

  async bumpRevisionsForApplicationsNamed(
    applicationIds: string[],
    name: string,
  ) {
    await Environment.updateMany(
      {
        applicationId: { $in: applicationIds },
        name,
      },
      { $inc: { configurationRevision: 1 } },
    )
  }

  async bumpRevisionForApplicationNamed(applicationId: string, name: string) {
    await Environment.updateOne(
      {
        applicationId,
        name,
      },
      { $inc: { configurationRevision: 1 } },
    )
  }
}

export const environmentRepository = new EnvironmentRepository()
