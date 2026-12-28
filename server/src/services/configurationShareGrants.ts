import { HttpError } from '../http/errors.js'
import { findApplicationOrThrow } from '../http/applicationLookup.js'
import { isDuplicateKeyError, isObjectId } from '../http/objectId.js'
import { Application } from '../models/application.js'
import { Configuration } from '../models/configuration.js'
import { ConfigurationGroup } from '../models/configurationGroup.js'
import {
  ConfigurationShareGrant,
  grantScopeKey,
  type ConfigurationShareGrantDocument,
  type PublicShareGrant,
  type ShareGrantStatus,
} from '../models/configurationShareGrant.js'
import { Environment } from '../models/environment.js'
import type { PublicUser } from '../models/user.js'
import { loadApplicationAccess } from './applicationAccess.js'
import { loadGroupNames, groupNameFor } from './configurationGroups.js'
import { bumpTargetEnvironmentRevisionForGrant } from './environmentRevision.js'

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

export async function listShareTargetsForUser(
  user: PublicUser,
  sourceApplicationId: string,
): Promise<ShareTarget[]> {
  await loadApplicationAccess(user, sourceApplicationId, 'write')
  const applications = await Application.find({
    _id: { $ne: sourceApplicationId },
    status: 'active',
  }).sort({ name: 1 })

  return applications.map((application) => ({
    id: String(application._id),
    appCode: application.appCode,
    name: application.name,
  }))
}

export async function listShareGrantsForUser(
  user: PublicUser,
  sourceApplicationId: string,
): Promise<PublicShareGrant[]> {
  await loadApplicationAccess(user, sourceApplicationId, 'read')
  await ensureShareGrantScopeKeys()
  const grants = await ConfigurationShareGrant.find({
    sourceApplicationId,
  }).sort({ createdAt: -1 })

  return presentShareGrants(grants)
}

export async function createShareGrantForUser(
  user: PublicUser,
  sourceApplicationId: string,
  input: CreateShareGrantInput,
): Promise<PublicShareGrant> {
  await loadApplicationAccess(user, sourceApplicationId, 'write')
  await ensureShareGrantScopeKeys()
  const environment = await findSourceEnvironment(
    sourceApplicationId,
    input.environmentId,
  )
  const targetApplication = await findTargetApplication(
    sourceApplicationId,
    input.targetApplicationId,
  )
  const scope = await resolveGrantScope(
    sourceApplicationId,
    String(environment._id),
    input,
  )
  await assertGrantIsNew(
    sourceApplicationId,
    String(targetApplication._id),
    String(environment._id),
    scope,
  )

  try {
    const grant = await ConfigurationShareGrant.create({
      sourceApplicationId,
      targetApplicationId: targetApplication._id,
      environmentId: environment._id,
      groupId: scope.groupId,
      configurationIds: scope.configurationIds,
      scopeKey: grantScopeKey(scope.groupId, scope.configurationIds),
      grantedBy: user.id,
      status: 'active',
    })
    await bumpTargetEnvironmentRevisionForGrant(grant)
    return presentShareGrant(grant)
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new HttpError(409, 'This share grant already exists.')
    }
    throw error
  }
}

export async function updateShareGrantStatusForUser(
  user: PublicUser,
  sourceApplicationId: string,
  grantId: string,
  status: ShareGrantStatus,
): Promise<PublicShareGrant> {
  await loadApplicationAccess(user, sourceApplicationId, 'write')
  await ensureShareGrantScopeKeys()
  const grant = await findGrantOrThrow(sourceApplicationId, grantId)
  if (grant.status === status) {
    return presentShareGrant(grant)
  }

  if (status === 'active') {
    await findTargetApplication(
      sourceApplicationId,
      String(grant.targetApplicationId),
    )
    await assertGrantIsNew(
      sourceApplicationId,
      String(grant.targetApplicationId),
      String(grant.environmentId),
      {
        groupId: grant.groupId ? String(grant.groupId) : null,
        configurationIds: grant.configurationIds.map((id) => String(id)).sort(),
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

  await bumpTargetEnvironmentRevisionForGrant(grant)
  return presentShareGrant(grant)
}

export async function loadSharedMachineConfigurations(
  targetApplicationId: string,
  environmentName: string,
): Promise<SharedMachineConfiguration[]> {
  const grants = await ConfigurationShareGrant.find({
    targetApplicationId,
    status: 'active',
  })
  if (grants.length === 0) {
    return []
  }

  const snapshots: SharedMachineConfiguration[] = []
  for (const grant of grants) {
    const snapshot = await snapshotForGrant(grant, environmentName)
    if (snapshot) {
      snapshots.push(snapshot)
    }
  }

  return mergeSharedSnapshots(snapshots)
}

export function mergeSharedSnapshots(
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

async function snapshotForGrant(
  grant: ConfigurationShareGrantDocument,
  environmentName: string,
): Promise<SharedMachineConfiguration | null> {
  const sourceApplication = await Application.findById(grant.sourceApplicationId)
  const sourceEnvironment = await Environment.findById(grant.environmentId)
  if (
    !sourceApplication ||
    sourceApplication.status !== 'active' ||
    !sourceEnvironment ||
    sourceEnvironment.status !== 'active' ||
    sourceEnvironment.name !== environmentName
  ) {
    return null
  }

  const activeGroups = await ConfigurationGroup.find({
    applicationId: sourceApplication._id,
    status: 'active',
  })
  if (
    grant.groupId &&
    !activeGroups.some((group) => String(group._id) === String(grant.groupId))
  ) {
    return null
  }

  const activeGroupIds = activeGroups.map((group) => group._id)
  const configurations = await Configuration.find({
    applicationId: sourceApplication._id,
    environmentId: sourceEnvironment._id,
    groupId: { $in: activeGroupIds },
    status: 'active',
    ...grantConfigurationFilter(grant),
  }).sort({ key: 1 })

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

function grantConfigurationFilter(grant: ConfigurationShareGrantDocument) {
  if (grant.groupId) {
    return { groupId: grant.groupId, isSecret: false }
  }

  return { _id: { $in: grant.configurationIds } }
}

async function presentShareGrant(
  grant: ConfigurationShareGrantDocument,
): Promise<PublicShareGrant> {
  const [presented] = await presentShareGrants([grant])
  if (!presented) {
    throw new HttpError(404, 'Share grant was not found.')
  }
  return presented
}

async function assertGrantIsNew(
  sourceApplicationId: string,
  targetApplicationId: string,
  environmentId: string,
  scope: { groupId: string | null; configurationIds: string[] },
  excludeGrantId?: string,
): Promise<void> {
  const existingGrants = await ConfigurationShareGrant.find({
    sourceApplicationId,
    targetApplicationId,
    environmentId,
    status: 'active',
  })
  const existing = existingGrants.find(
    (grant) =>
      String(grant._id) !== excludeGrantId && grantMatchesScope(grant, scope),
  )
  if (existing) {
    throw new HttpError(409, 'This share grant already exists.')
  }
}

function grantMatchesScope(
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

async function presentShareGrants(
  grants: ConfigurationShareGrantDocument[],
): Promise<PublicShareGrant[]> {
  const targetIds = grants.map((grant) => grant.targetApplicationId)
  const environmentIds = grants.map((grant) => grant.environmentId)
  const [targets, environments] = await Promise.all([
    Application.find({ _id: { $in: targetIds } }),
    Environment.find({ _id: { $in: environmentIds } }),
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
        await loadGroupNames(sourceApplicationId),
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
        ? groupNameFor(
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

async function findSourceEnvironment(
  applicationId: string,
  environmentId: string,
) {
  if (!isObjectId(environmentId)) {
    throw new HttpError(400, 'Enter a valid environment id.')
  }

  const environment = await Environment.findOne({
    _id: environmentId,
    applicationId,
  })
  if (!environment) {
    throw new HttpError(404, 'Environment was not found.')
  }

  return environment
}

async function findTargetApplication(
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

async function resolveGrantScope(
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
    const group = await ConfigurationGroup.findOne({
      _id: input.groupId,
      applicationId: sourceApplicationId,
      status: 'active',
    })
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

  const configurations = await Configuration.find({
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

async function findGrantOrThrow(
  sourceApplicationId: string,
  grantId: string,
): Promise<ConfigurationShareGrantDocument> {
  if (!isObjectId(grantId)) {
    throw new HttpError(400, 'Enter a valid share grant id.')
  }

  const grant = await ConfigurationShareGrant.findOne({
    _id: grantId,
    sourceApplicationId,
  })
  if (!grant) {
    throw new HttpError(404, 'Share grant was not found.')
  }

  return grant
}

async function ensureShareGrantScopeKeys(): Promise<void> {
  const grants = await ConfigurationShareGrant.find({
    $or: [{ scopeKey: { $exists: false } }, { scopeKey: '' }],
  })
  for (const grant of grants) {
    grant.scopeKey = grantScopeKey(grant.groupId, grant.configurationIds)
    await grant.save()
  }

  await ConfigurationShareGrant.syncIndexes()
}
