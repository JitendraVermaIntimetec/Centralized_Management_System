import { Application } from '../models/application.js'
import type { DocumentId } from './ids.js'

export class ApplicationRepository {
  findAllSortedByName() {
    return Application.find().sort({ name: 1 })
  }

  findAll() {
    return Application.find()
  }

  findById(applicationId: string) {
    return Application.findById(applicationId)
  }

  findByAppCode(appCode: string) {
    return Application.findOne({ appCode })
  }

  findByIds(applicationIds: DocumentId[]) {
    return Application.find({ _id: { $in: applicationIds } }).sort({ name: 1 })
  }

  findActiveExcept(applicationId: string) {
    return Application.find({
      _id: { $ne: applicationId },
      status: 'active',
    }).sort({ name: 1 })
  }

  create(input: {
    appCode: string
    name: string
    description: string
    status: 'active'
    createdBy: string | undefined
  }) {
    return Application.create(input)
  }
}

export const applicationRepository = new ApplicationRepository()
