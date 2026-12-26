import { HttpError } from '../http/errors.js'
import { isObjectId } from '../http/objectId.js'
import { Configuration } from '../models/configuration.js'
import {
  ConfigurationVersion,
  toPublicConfigurationVersion,
  type PublicConfigurationVersion,
} from '../models/configurationVersion.js'
import { Environment } from '../models/environment.js'
import { User } from '../models/user.js'
import type { PublicUser } from '../models/user.js'
import { loadApplicationAccess } from './applicationAccess.js'
import { groupNameFor, loadGroupNames } from './configurationGroups.js'
import { loadReadableConfiguration } from './configurations.js'

const historySearchLimit = 200

export type ConfigurationHistorySearchQuery = {
  applicationId: string
  environmentId?: string
  groupId?: string
  q?: string
  from?: string
  to?: string
}

export type ConfigurationHistorySearchResult = {
  id: string
  applicationId: string
  applicationName: string
  environmentId: string
  environmentName: string
  groupId: string
  groupName: string
  key: string
  dataType: string
  isSecret: boolean
  status: string
  value: unknown
  version: number
  createdAt: string
}

export async function listConfigurationVersionsForUser(
  user: PublicUser,
  configurationId: string,
): Promise<PublicConfigurationVersion[]> {
  const configuration = await loadReadableConfiguration(user, configurationId)
  const versions = await ConfigurationVersion.find({
    configurationId: configuration._id,
  }).sort({ version: -1 })
  const namesById = await loadUserNames(
    versions.map((version) => String(version.createdBy)),
  )

  return versions.map((version) =>
    toPublicConfigurationVersion(
      version,
      namesById.get(String(version.createdBy)) ?? 'Unknown user',
      configuration.isSecret,
    ),
  )
}

export async function searchConfigurationHistoryForUser(
  user: PublicUser,
  query: ConfigurationHistorySearchQuery,
): Promise<ConfigurationHistorySearchResult[]> {
  if (!query.applicationId) {
    throw new HttpError(400, 'Select an application to search history.')
  }

  const access = await loadApplicationAccess(user, query.applicationId, 'read')
  const configurations = await Configuration.find(
    configurationSearchFilter(query),
  ).sort({ createdAt: 1 })
  if (configurations.length === 0) {
    return []
  }

  const versions = await ConfigurationVersion.find({
    configurationId: {
      $in: configurations.map((configuration) => configuration._id),
    },
    ...versionDateFilter(query),
  })
  const versionsByConfiguration = groupVersionsByConfiguration(versions)
  const matchingConfigurations = configurations
    .filter((configuration) =>
      configurationMatchesHistorySearch(
        configuration.key,
        versionsByConfiguration.get(String(configuration._id)) ?? [],
        query,
      ),
    )
    .slice(0, historySearchLimit)
  const [groupNames, environmentNames] = await Promise.all([
    loadGroupNames(query.applicationId),
    loadEnvironmentNames(query.applicationId),
  ])

  return matchingConfigurations.map((configuration) => ({
    id: String(configuration._id),
    applicationId: String(configuration.applicationId),
    applicationName: access.application.name,
    environmentId: String(configuration.environmentId),
    environmentName:
      environmentNames.get(String(configuration.environmentId)) ?? '',
    groupId: String(configuration.groupId),
    groupName: groupNameFor(configuration.groupId, groupNames),
    key: configuration.key,
    dataType: configuration.dataType,
    isSecret: configuration.isSecret,
    status: configuration.status,
    value: configuration.isSecret ? null : configuration.currentValue,
    version: configuration.currentVersion,
    createdAt: configuration.createdAt.toISOString(),
  }))
}

export function assertRollbackVersion(version: unknown): number {
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new HttpError(400, 'Select a valid version to restore.')
  }

  return version
}

function configurationSearchFilter(query: ConfigurationHistorySearchQuery) {
  const filter: Record<string, unknown> = {
    applicationId: query.applicationId,
  }

  if (query.environmentId) {
    if (!isObjectId(query.environmentId)) {
      throw new HttpError(400, 'Enter a valid environment id.')
    }
    filter.environmentId = query.environmentId
  }

  if (query.groupId) {
    if (!isObjectId(query.groupId)) {
      throw new HttpError(400, 'Enter a valid group id.')
    }
    filter.groupId = query.groupId
  }

  return filter
}

function groupVersionsByConfiguration(
  versions: Array<{ configurationId: unknown; changeReason: string }>,
): Map<string, string[]> {
  const versionsByConfiguration = new Map<string, string[]>()
  for (const version of versions) {
    const configurationId = String(version.configurationId)
    const reasons = versionsByConfiguration.get(configurationId) ?? []
    reasons.push(version.changeReason)
    versionsByConfiguration.set(configurationId, reasons)
  }
  return versionsByConfiguration
}

function configurationMatchesHistorySearch(
  key: string,
  changeReasons: string[],
  query: ConfigurationHistorySearchQuery,
): boolean {
  const hasDateFilter = Boolean(query.from || query.to)
  const matchesText =
    historyMatchesSearch(key, '', query.q) ||
    changeReasons.some((changeReason) =>
      historyMatchesSearch(key, changeReason, query.q),
    )

  if (!hasDateFilter) {
    return matchesText
  }

  return changeReasons.length > 0 && matchesText
}

function historyMatchesSearch(
  key: string,
  changeReason: string,
  searchText: string | undefined,
): boolean {
  const normalizedSearch = searchText?.trim().toLowerCase() ?? ''
  if (normalizedSearch.length === 0) {
    return true
  }

  return (
    key.toLowerCase().includes(normalizedSearch) ||
    changeReason.toLowerCase().includes(normalizedSearch)
  )
}

function versionDateFilter(query: ConfigurationHistorySearchQuery) {
  const createdAt: { $gte?: Date; $lte?: Date } = {}
  if (query.from) {
    createdAt.$gte = parseSearchDate(query.from, 'start')
  }
  if (query.to) {
    createdAt.$lte = parseSearchDate(query.to, 'end')
  }

  return Object.keys(createdAt).length > 0 ? { createdAt } : {}
}

function parseSearchDate(value: string, boundary: 'start' | 'end'): Date {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, 'Enter a valid history date.')
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value) && boundary === 'end') {
    parsed.setUTCHours(23, 59, 59, 999)
  }

  return parsed
}

async function loadEnvironmentNames(
  applicationId: string,
): Promise<Map<string, string>> {
  const environments = await Environment.find({ applicationId })
  return new Map(
    environments.map((environment) => [
      String(environment._id),
      environment.name,
    ]),
  )
}

async function loadUserNames(
  userIds: string[],
): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(userIds)]
  const users = await User.find({ _id: { $in: uniqueIds } })
  return new Map(users.map((user) => [String(user._id), user.name]))
}
