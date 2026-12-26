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

export type ConfigurationHistorySearchResponse = {
  results: ConfigurationHistorySearchResult[]
  truncated: boolean
}

export async function listConfigurationVersionsForUser(
  user: PublicUser,
  configurationId: string,
): Promise<PublicConfigurationVersion[]> {
  const { configuration } = await loadReadableConfiguration(
    user,
    configurationId,
  )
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
): Promise<ConfigurationHistorySearchResponse> {
  if (!query.applicationId) {
    throw new HttpError(400, 'Select an application to search history.')
  }

  const access = await loadApplicationAccess(user, query.applicationId, 'read')
  const configurationFilter = configurationSearchFilter(query)
  const matchingVersions = await loadNewestMatchingVersions(
    configurationFilter,
    query,
  )
  const truncated = matchingVersions.length > historySearchLimit
  const page = matchingVersions.slice(0, historySearchLimit)
  if (page.length === 0) {
    return { results: [], truncated: false }
  }

  const configurations = await Configuration.find({
    _id: { $in: page.map((entry) => entry.configurationId) },
  })
  const configurationsById = new Map(
    configurations.map((configuration) => [
      String(configuration._id),
      configuration,
    ]),
  )
  const [groupNames, environmentNames] = await Promise.all([
    loadGroupNames(query.applicationId),
    loadEnvironmentNames(query.applicationId),
  ])

  return {
    truncated,
    results: page.flatMap((entry) => {
      const configuration = configurationsById.get(entry.configurationId)
      if (!configuration) {
        return []
      }

      return [
        {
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
          value: configuration.isSecret ? null : entry.value,
          version: entry.version,
          createdAt: entry.createdAt.toISOString(),
        },
      ]
    }),
  }
}

async function loadNewestMatchingVersions(
  configurationFilter: Record<string, unknown>,
  query: ConfigurationHistorySearchQuery,
): Promise<
  Array<{
    configurationId: string
    version: number
    value: unknown
    createdAt: Date
  }>
> {
  const configurations = await Configuration.find(configurationFilter).select(
    '_id key',
  )
  if (configurations.length === 0) {
    return []
  }

  const searchText = query.q?.trim() ?? ''
  const keyMatchIds = configurations
    .filter((configuration) =>
      searchText.length === 0
        ? true
        : configuration.key.toLowerCase().includes(searchText.toLowerCase()),
    )
    .map((configuration) => configuration._id)

  const versionFilter: Record<string, unknown> = {
    configurationId: {
      $in: configurations.map((configuration) => configuration._id),
    },
    ...versionDateFilter(query),
  }
  if (searchText.length > 0) {
    versionFilter.$or = [
      { changeReason: searchPattern(searchText) },
      { configurationId: { $in: keyMatchIds } },
    ]
  }

  const groupedVersions = await ConfigurationVersion.aggregate<{
    _id: unknown
    version: number
    value: unknown
    createdAt: Date
  }>([
    { $match: versionFilter },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$configurationId',
        version: { $first: '$version' },
        value: { $first: '$value' },
        createdAt: { $first: '$createdAt' },
      },
    },
    { $sort: { createdAt: -1 } },
    { $limit: historySearchLimit + 1 },
  ])

  return groupedVersions.map((entry) => ({
    configurationId: String(entry._id),
    version: entry.version,
    value: entry.value,
    createdAt: entry.createdAt,
  }))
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

function versionDateFilter(query: ConfigurationHistorySearchQuery) {
  const createdAt: { $gte?: Date; $lte?: Date } = {}
  if (query.from) {
    createdAt.$gte = parseSearchDate(query.from)
  }
  if (query.to) {
    createdAt.$lte = parseSearchDate(query.to)
  }

  return Object.keys(createdAt).length > 0 ? { createdAt } : {}
}

function parseSearchDate(value: string): Date {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, 'Enter a valid history date.')
  }

  return parsed
}

function searchPattern(searchText: string) {
  return {
    $regex: searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    $options: 'i',
  }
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
