import { HttpError } from '../http/errors.js'
import { findApplicationOrThrow } from '../http/applicationLookup.js'
import { isDuplicateKeyError, isObjectId } from '../http/objectId.js'
import {
  grantScopeKey,
  type ConfigurationShareGrantDocument,
  type PublicShareGrant,
  type ShareGrantStatus,
} from '../models/configurationShareGrant.js'
import type { PublicUser } from '../models/user.js'
import { applicationRepository } from '../repositories/applicationRepository.js'
import { configurationGroupRepository } from '../repositories/configurationGroupRepository.js'
import { configurationRepository } from '../repositories/configurationRepository.js'
import { environmentRepository } from '../repositories/environmentRepository.js'
import { shareGrantRepository } from '../repositories/shareGrantRepository.js'
import { applicationAccessService } from './applicationAccess.js'
import { auditRecorder } from './auditRecorder.js'
import { configurationGroupService } from './configurationGroups.js'
import { environmentRevisionService } from './environmentRevision.js'

export type ShareTarget = {
  id: string
  appCode: string
  name: string
}

export type CreateShareGrantInput = {
  targetApplicationId: string
  environmentId: string
  groupId?: string
  configurationIds?: string[]
}

export type SharedMachineConfiguration = {
  application: string
  revision: number
  groups: { id: string; name: string }[]
  configurations: {
    key: string
    groupId: string
    dataType: string
    currentValue: unknown
  }[]
}

export class ConfigurationShareGrantService {
  async listShareTargetsForUser(
    user: PublicUser,
    sourceApplicationId: string,
  ): Promise<ShareTarget[]> {
    await applicationAccessService.loadApplicationAccess(
      user,
      sourceApplicationId,
      'write',
    )
    const applications =
      await applicationRepository.findActiveExcept(sourceApplicationId)

    return applications.map((application) => ({
      id: String(application._id),
      appCode: application.appCode,
      name: application.name,
    }))
  }

  async listShareGrantsForUser(
    user: PublicUser,
    sourceApplicationId: string,
  ): Promise<PublicShareGrant[]> {
    await applicationAccessService.loadApplicationAccess(
      user,
      sourceApplicationId,
      'read',
    )
    await this.ensureShareGrantScopeKeys()
    const grants =
      await shareGrantRepository.findBySourceApplication(sourceApplicationId)

    return this.presentShareGrants(grants)
  }

  async createShareGrantForUser(
    user: PublicUser,
    sourceApplicationId: string,
    input: CreateShareGrantInput,
  ): Promise<PublicShareGrant> {
    await applicationAccessService.loadApplicationAccess(
      user,
      sourceApplicationId,
      'write',
    )
    await this.ensureShareGrantScopeKeys()
    const environment = await this.findSourceEnvironment(
      sourceApplicationId,
      input.environmentId,
    )
    const targetApplication = await this.findTargetApplication(
      sourceApplicationId,
      input.targetApplicationId,
    )
    const scope = await this.resolveGrantScope(
      sourceApplicationId,
      String(environment._id),
      input,
    )
    await this.assertGrantIsNew(
      sourceApplicationId,
      String(targetApplication._id),
      String(environment._id),
      scope,
    )

    let presented: PublicShareGrant
    try {
      const grant = await shareGrantRepository.create({
        sourceApplicationId,
        targetApplicationId: targetApplication._id,
        environmentId: environment._id,
        groupId: scope.groupId,
        configurationIds: scope.configurationIds,
        scopeKey: grantScopeKey(scope.groupId, scope.configurationIds),
        grantedBy: user.id,
        status: 'active',
      })
      await environmentRevisionService.bumpTargetEnvironmentRevisionForGrant(
        grant,
      )
      presented = await this.presentShareGrant(grant)
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new HttpError(409, 'This share grant already exists.')
      }
      throw error
    }

    await auditRecorder.recordCmsAction({
      actorId: user.id,
      applicationId: sourceApplicationId,
      environmentId: String(environment._id),
      action: 'CREATE',
      category: 'CONFIGURATION',
      entityType: 'SHARE_GRANT',
      entityId: presented.id,
      summary: `Shared configuration with ${presented.targetAppCode}`,
      changes: {
        targetApplicationId: { after: presented.targetApplicationId },
        status: { after: presented.status },
      },
    })
    return presented
  }

  async updateShareGrantStatusForUser(
    user: PublicUser,
    sourceApplicationId: string,
    grantId: string,
    status: ShareGrantStatus,
  ): Promise<PublicShareGrant> {
    await applicationAccessService.loadApplicationAccess(
      user,
      sourceApplicationId,
      'write',
    )
    await this.ensureShareGrantScopeKeys()
    const grant = await this.findGrantOrThrow(sourceApplicationId, grantId)
    if (grant.status === status) {
      return this.presentShareGrant(grant)
    }

    const previousStatus = grant.status

    if (status === 'active') {
      await this.findTargetApplication(
        sourceApplicationId,
        String(grant.targetApplicationId),
      )
      await this.assertGrantIsNew(
        sourceApplicationId,
        String(grant.targetApplicationId),
        String(grant.environmentId),
        {
          groupId: grant.groupId ? String(grant.groupId) : null,
          configurationIds: grant.configurationIds
            .map((id) => String(id))
            .sort(),
        },
        String(grant._id),
      )
    }

    grant.status = status
    grant.scopeKey = grantScopeKey(grant.groupId, grant.configurationIds)
    try {
      await grant.save()
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new HttpError(409, 'This share grant already exists.')
      }
      throw error
    }

    await environmentRevisionService.bumpTargetEnvironmentRevisionForGrant(grant)
    await auditRecorder.recordCmsAction({
      actorId: user.id,
      applicationId: sourceApplicationId,
      environmentId: String(grant.environmentId),
      action: 'UPDATE',
      category: 'CONFIGURATION',
      entityType: 'SHARE_GRANT',
      entityId: String(grant._id),
      summary: `Changed share grant status to ${status}`,
      changes: {
        status: { before: previousStatus, after: status },
      },
    })
    return this.presentShareGrant(grant)
  }

  async loadSharedMachineConfigurations(
    targetApplicationId: string,
    environmentName: string,
  ): Promise<SharedMachineConfiguration[]> {
    const grants =
      await shareGrantRepository.findActiveForTarget(targetApplicationId)
    if (grants.length === 0) {
      return []
    }

    const snapshots: SharedMachineConfiguration[] = []
    for (const grant of grants) {
      const snapshot = await this.snapshotForGrant(grant, environmentName)
      if (snapshot) {
        snapshots.push(snapshot)
      }
    }

    return this.mergeSharedSnapshots(snapshots)
  }

  mergeSharedSnapshots(
    snapshots: SharedMachineConfiguration[],
  ): SharedMachineConfiguration[] {
    const merged = new Map<string, SharedMachineConfiguration>()

    for (const snapshot of snapshots) {
      const current = merged.get(snapshot.application)
      if (!current) {
        merged.set(snapshot.application, {
          ...snapshot,
          groups: [...snapshot.groups],
          configurations: [...snapshot.configurations],
        })
        continue
      }

      current.revision = Math.max(current.revision, snapshot.revision)
      for (const group of snapshot.groups) {
        if (!current.groups.some((existing) => existing.id === group.id)) {
          current.groups.push(group)
        }
      }
      for (const configuration of snapshot.configurations) {
        const alreadyIncluded = current.configurations.some(
          (existing) =>
            existing.groupId === configuration.groupId &&
            existing.key === configuration.key,
        )
        if (!alreadyIncluded) {
          current.configurations.push(configuration)
        }
      }
    }

    return [...merged.values()].sort((left, right) =>
      left.application.localeCompare(right.application),
    )
  }

  private async snapshotForGrant(
    grant: ConfigurationShareGrantDocument,
    environmentName: string,
  ): Promise<SharedMachineConfiguration | null> {
    const sourceApplication = await applicationRepository.findById(
      String(grant.sourceApplicationId),
    )
    const sourceEnvironment = await environmentRepository.findById(
      grant.environmentId,
    )
    if (
      !sourceApplication ||
      sourceApplication.status !== 'active' ||
      !sourceEnvironment ||
      sourceEnvironment.status !== 'active' ||
      sourceEnvironment.name !== environmentName
    ) {
      return null
    }

    const activeGroups =
      await configurationGroupRepository.findActiveByApplication(
        sourceApplication._id,
      )
    if (
      grant.groupId &&
      !activeGroups.some((group) => String(group._id) === String(grant.groupId))
    ) {
      return null
    }

    const activeGroupIds = activeGroups.map((group) => group._id)
    const configurations = await configurationRepository.find({
      applicationId: sourceApplication._id,
      environmentId: sourceEnvironment._id,
      groupId: { $in: activeGroupIds },
      status: 'active',
      ...this.grantConfigurationFilter(grant),
    })
    configurations.sort((left, right) => left.key.localeCompare(right.key))

    const usedGroupIds = new Set(
      configurations.map((configuration) => String(configuration.groupId)),
    )

    return {
      application: sourceApplication.appCode,
      revision: sourceEnvironment.configurationRevision ?? 0,
      groups: activeGroups
        .filter((group) => usedGroupIds.has(String(group._id)))
        .map((group) => ({ id: String(group._id), name: group.name })),
      configurations: configurations.map((configuration) => ({
        key: configuration.key,
        groupId: String(configuration.groupId),
        dataType: configuration.dataType,
        currentValue: configuration.currentValue,
      })),
    }
  }

  private grantConfigurationFilter(grant: ConfigurationShareGrantDocument) {
    if (grant.groupId) {
      return { groupId: grant.groupId, isSecret: false }
    }

    return { _id: { $in: grant.configurationIds } }
  }

  private async presentShareGrant(
    grant: ConfigurationShareGrantDocument,
  ): Promise<PublicShareGrant> {
    const [presented] = await this.presentShareGrants([grant])
    if (!presented) {
      throw new HttpError(404, 'Share grant was not found.')
    }
    return presented
  }

  private async assertGrantIsNew(
    sourceApplicationId: string,
    targetApplicationId: string,
    environmentId: string,
    scope: { groupId: string | null; configurationIds: string[] },
    excludeGrantId?: string,
  ): Promise<void> {
    const existingGrants = await shareGrantRepository.findActiveForScope(
      sourceApplicationId,
      targetApplicationId,
      environmentId,
    )
    const existing = existingGrants.find(
      (grant) =>
        String(grant._id) !== excludeGrantId &&
        this.grantMatchesScope(grant, scope),
    )
    if (existing) {
      throw new HttpError(409, 'This share grant already exists.')
    }
  }

  private grantMatchesScope(
    grant: ConfigurationShareGrantDocument,
    scope: { groupId: string | null; configurationIds: string[] },
  ): boolean {
    const grantGroupId = grant.groupId ? String(grant.groupId) : null
    if (grantGroupId !== scope.groupId) {
      return false
    }

    const grantKeyIds = grant.configurationIds.map((id) => String(id)).sort()
    return grantKeyIds.join(',') === scope.configurationIds.join(',')
  }

  private async presentShareGrants(
    grants: ConfigurationShareGrantDocument[],
  ): Promise<PublicShareGrant[]> {
    const targetIds = grants.map((grant) => grant.targetApplicationId)
    const environmentIds = grants.map((grant) => grant.environmentId)
    const [targets, environments] = await Promise.all([
      applicationRepository.findByIds(targetIds),
      environmentRepository.findByIds(environmentIds),
    ])
    const targetsById = new Map(
      targets.map((application) => [String(application._id), application]),
    )
    const environmentsById = new Map(
      environments.map((environment) => [String(environment._id), environment]),
    )
    const groupNamesByApplication = new Map<string, Map<string, string>>()

    const presented: PublicShareGrant[] = []
    for (const grant of grants) {
      const sourceApplicationId = String(grant.sourceApplicationId)
      if (!groupNamesByApplication.has(sourceApplicationId)) {
        groupNamesByApplication.set(
          sourceApplicationId,
          await configurationGroupService.loadGroupNames(sourceApplicationId),
        )
      }

      const target = targetsById.get(String(grant.targetApplicationId))
      const environment = environmentsById.get(String(grant.environmentId))
      presented.push({
        id: String(grant._id),
        sourceApplicationId,
        targetApplicationId: String(grant.targetApplicationId),
        targetAppCode: target?.appCode ?? '',
        targetApplicationName: target?.name ?? '',
        environmentId: String(grant.environmentId),
        environmentName: environment?.name ?? '',
        groupId: grant.groupId ? String(grant.groupId) : null,
        groupName: grant.groupId
          ? configurationGroupService.groupNameFor(
              grant.groupId,
              groupNamesByApplication.get(sourceApplicationId) ?? new Map(),
            )
          : null,
        configurationIds: grant.configurationIds.map((id) => String(id)),
        status: grant.status,
        createdAt: grant.createdAt.toISOString(),
      })
    }

    return presented
  }

  private async findSourceEnvironment(
    applicationId: string,
    environmentId: string,
  ) {
    if (!isObjectId(environmentId)) {
      throw new HttpError(400, 'Enter a valid environment id.')
    }

    const environment = await environmentRepository.findOneForApplication(
      applicationId,
      environmentId,
    )
    if (!environment) {
      throw new HttpError(404, 'Environment was not found.')
    }

    return environment
  }

  private async findTargetApplication(
    sourceApplicationId: string,
    targetApplicationId: string,
  ) {
    if (sourceApplicationId === targetApplicationId) {
      throw new HttpError(400, 'Share a configuration with a different application.')
    }

    const targetApplication = await findApplicationOrThrow(targetApplicationId)
    if (targetApplication.status !== 'active') {
      throw new HttpError(409, 'The target application is inactive.')
    }

    return targetApplication
  }

  private async resolveGrantScope(
    sourceApplicationId: string,
    environmentId: string,
    input: CreateShareGrantInput,
  ): Promise<{
    groupId: string | null
    configurationIds: string[]
  }> {
    const hasGroup = Boolean(input.groupId)
    const configurationIds = input.configurationIds ?? []
    const hasKeys = configurationIds.length > 0

    if (hasGroup === hasKeys) {
      throw new HttpError(
        400,
        'Share either a group or one or more configuration keys.',
      )
    }

    if (input.groupId) {
      if (!isObjectId(input.groupId)) {
        throw new HttpError(400, 'Enter a valid group id.')
      }
      const group =
        await configurationGroupRepository.findActiveOneForApplication(
          sourceApplicationId,
          input.groupId,
        )
      if (!group) {
        throw new HttpError(404, 'Configuration group was not found.')
      }
      return { groupId: String(group._id), configurationIds: [] }
    }

    for (const configurationId of configurationIds) {
      if (!isObjectId(configurationId)) {
        throw new HttpError(400, 'Enter a valid configuration id.')
      }
    }

    const configurations = await configurationRepository.find({
      _id: { $in: configurationIds },
      applicationId: sourceApplicationId,
      environmentId,
    })
    if (configurations.length !== configurationIds.length) {
      throw new HttpError(
        404,
        'One or more configuration keys were not found in this environment.',
      )
    }

    return {
      groupId: null,
      configurationIds: [...configurationIds].sort(),
    }
  }

  private async findGrantOrThrow(
    sourceApplicationId: string,
    grantId: string,
  ): Promise<ConfigurationShareGrantDocument> {
    if (!isObjectId(grantId)) {
      throw new HttpError(400, 'Enter a valid share grant id.')
    }

    const grant = await shareGrantRepository.findOneForSource(
      sourceApplicationId,
      grantId,
    )
    if (!grant) {
      throw new HttpError(404, 'Share grant was not found.')
    }

    return grant
  }

  private async ensureShareGrantScopeKeys(): Promise<void> {
    const grants = await shareGrantRepository.findMissingScopeKeys()
    for (const grant of grants) {
      grant.scopeKey = grantScopeKey(grant.groupId, grant.configurationIds)
      await grant.save()
    }

    await shareGrantRepository.syncIndexes()
  }
}

export const configurationShareGrantService =
  new ConfigurationShareGrantService()

export function listShareTargetsForUser(
  user: PublicUser,
  sourceApplicationId: string,
): Promise<ShareTarget[]> {
  return configurationShareGrantService.listShareTargetsForUser(
    user,
    sourceApplicationId,
  )
}

export function listShareGrantsForUser(
  user: PublicUser,
  sourceApplicationId: string,
): Promise<PublicShareGrant[]> {
  return configurationShareGrantService.listShareGrantsForUser(
    user,
    sourceApplicationId,
  )
}

export function createShareGrantForUser(
  user: PublicUser,
  sourceApplicationId: string,
  input: CreateShareGrantInput,
): Promise<PublicShareGrant> {
  return configurationShareGrantService.createShareGrantForUser(
    user,
    sourceApplicationId,
    input,
  )
}

export function updateShareGrantStatusForUser(
  user: PublicUser,
  sourceApplicationId: string,
  grantId: string,
  status: ShareGrantStatus,
): Promise<PublicShareGrant> {
  return configurationShareGrantService.updateShareGrantStatusForUser(
    user,
    sourceApplicationId,
    grantId,
    status,
  )
}

export function loadSharedMachineConfigurations(
  targetApplicationId: string,
  environmentName: string,
): Promise<SharedMachineConfiguration[]> {
  return configurationShareGrantService.loadSharedMachineConfigurations(
    targetApplicationId,
    environmentName,
  )
}

export function mergeSharedSnapshots(
  snapshots: SharedMachineConfiguration[],
): SharedMachineConfiguration[] {
  return configurationShareGrantService.mergeSharedSnapshots(snapshots)
}
