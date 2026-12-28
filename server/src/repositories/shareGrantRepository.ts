import { ConfigurationShareGrant } from '../models/configurationShareGrant.js'
import type { DocumentId } from './ids.js'

export class ShareGrantRepository {
  findBySourceApplication(sourceApplicationId: string) {
    return ConfigurationShareGrant.find({ sourceApplicationId }).sort({
      createdAt: -1,
    })
  }

  findActiveForTarget(targetApplicationId: string) {
    return ConfigurationShareGrant.find({
      targetApplicationId,
      status: 'active',
    })
  }

  findActiveTargetIds(sourceApplicationId: string, sourceEnvironmentId: string) {
    return ConfigurationShareGrant.find({
      sourceApplicationId,
      environmentId: sourceEnvironmentId,
      status: 'active',
    }).select('targetApplicationId')
  }

  findMissingScopeKeys() {
    return ConfigurationShareGrant.find({
      $or: [{ scopeKey: { $exists: false } }, { scopeKey: '' }],
    })
  }

  syncIndexes() {
    return ConfigurationShareGrant.syncIndexes()
  }

  findActiveForScope(
    sourceApplicationId: string,
    targetApplicationId: string,
    environmentId: string,
  ) {
    return ConfigurationShareGrant.find({
      sourceApplicationId,
      targetApplicationId,
      environmentId,
      status: 'active',
    })
  }

  findOneForSource(sourceApplicationId: string, grantId: string) {
    return ConfigurationShareGrant.findOne({
      _id: grantId,
      sourceApplicationId,
    })
  }

  create(input: {
    sourceApplicationId: string
    targetApplicationId: DocumentId
    environmentId: DocumentId
    groupId: string | null
    configurationIds: string[]
    scopeKey: string
    grantedBy: string
    status: 'active'
  }) {
    return ConfigurationShareGrant.create(input)
  }
}

export const shareGrantRepository = new ShareGrantRepository()
