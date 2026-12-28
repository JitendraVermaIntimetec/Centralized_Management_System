import { HttpError } from '../http/errors.js'
import { isObjectId } from '../http/objectId.js'
import {
  toPublicConfigurationVersion,
  type PublicConfigurationVersion,
} from '../models/configurationVersion.js'
import type { PublicUser } from '../models/user.js'
import { configurationRepository } from '../repositories/configurationRepository.js'
import { configurationVersionRepository } from '../repositories/configurationVersionRepository.js'
import { environmentRepository } from '../repositories/environmentRepository.js'
import { userRepository } from '../repositories/userRepository.js'
import { applicationAccessService } from './applicationAccess.js'
import { configurationGroupService } from './configurationGroups.js'
import { configurationService } from './configurations.js'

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

export class ConfigurationHistoryService {
  async listConfigurationVersionsForUser(
    user: PublicUser,
    configurationId: string,
  ): Promise<PublicConfigurationVersion[]> {
    const { configuration } =
      await configurationService.loadReadableConfiguration(
        user,
        configurationId,
      )
    const versions = await configurationVersionRepository.findByConfiguration(
      configuration._id,
    )
    const namesById = await this.loadUserNames(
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

  async searchConfigurationHistoryForUser(
    user: PublicUser,
    query: ConfigurationHistorySearchQuery,
  ): Promise<ConfigurationHistorySearchResponse> {
    if (!query.applicationId) {
      throw new HttpError(400, 'Select an application to search history.')
    }

    const access = await applicationAccessService.loadApplicationAccess(
      user,
      query.applicationId,
      'read',
    )
    const matchingVersions = await this.loadNewestMatchingVersions(
      this.configurationSearchFilter(query),
      query,
    )
    const truncated = matchingVersions.length > historySearchLimit
    const page = matchingVersions.slice(0, historySearchLimit)
    if (page.length === 0) {
      return { results: [], truncated: false }
    }

    const configurations = await configurationRepository.findByIds(
      page.map((entry) => entry.configurationId),
    )
    const configurationsById = new Map(
      configurations.map((configuration) => [
        String(configuration._id),
        configuration,
      ]),
    )
    const [groupNames, environmentNames] = await Promise.all([
      configurationGroupService.loadGroupNames(query.applicationId),
      this.loadEnvironmentNames(query.applicationId),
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
            groupName: configurationGroupService.groupNameFor(
              configuration.groupId,
              groupNames,
            ),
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

  assertRollbackVersion(version: unknown): number {
    if (
      typeof version !== 'number' ||
      !Number.isInteger(version) ||
      version < 1
    ) {
      throw new HttpError(400, 'Select a valid version to restore.')
    }

    return version
  }

  private configurationSearchFilter(query: ConfigurationHistorySearchQuery) {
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

  private async loadNewestMatchingVersions(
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
    const configurations =
      await configurationRepository.findKeys(configurationFilter)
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
      ...this.versionDateFilter(query),
    }
    if (searchText.length > 0) {
      versionFilter.$or = [
        { changeReason: this.searchPattern(searchText) },
        { configurationId: { $in: keyMatchIds } },
      ]
    }

    const groupedVersions =
      await configurationVersionRepository.findNewestMatching(
        versionFilter,
        historySearchLimit + 1,
      )

    return groupedVersions.map((entry) => ({
      configurationId: String(entry._id),
      version: entry.version,
      value: entry.value,
      createdAt: entry.createdAt,
    }))
  }

  private versionDateFilter(query: ConfigurationHistorySearchQuery) {
    const createdAt: { $gte?: Date; $lte?: Date } = {}
    if (query.from) {
      createdAt.$gte = this.parseSearchDate(query.from)
    }
    if (query.to) {
      createdAt.$lte = this.parseSearchDate(query.to)
    }

    return Object.keys(createdAt).length > 0 ? { createdAt } : {}
  }

  private parseSearchDate(value: string): Date {
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) {
      throw new HttpError(400, 'Enter a valid history date.')
    }

    return parsed
  }

  private searchPattern(searchText: string) {
    return {
      $regex: searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      $options: 'i',
    }
  }

  private async loadEnvironmentNames(
    applicationId: string,
  ): Promise<Map<string, string>> {
    const environments =
      await environmentRepository.findUnsortedByApplication(applicationId)
    return new Map(
      environments.map((environment) => [
        String(environment._id),
        environment.name,
      ]),
    )
  }

  private async loadUserNames(userIds: string[]): Promise<Map<string, string>> {
    const uniqueIds = [...new Set(userIds)]
    const users = await userRepository.findByIds(uniqueIds)
    return new Map(users.map((user) => [String(user._id), user.name]))
  }
}

export const configurationHistoryService = new ConfigurationHistoryService()

export function listConfigurationVersionsForUser(
  user: PublicUser,
  configurationId: string,
): Promise<PublicConfigurationVersion[]> {
  return configurationHistoryService.listConfigurationVersionsForUser(
    user,
    configurationId,
  )
}

export function searchConfigurationHistoryForUser(
  user: PublicUser,
  query: ConfigurationHistorySearchQuery,
): Promise<ConfigurationHistorySearchResponse> {
  return configurationHistoryService.searchConfigurationHistoryForUser(
    user,
    query,
  )
}

export function assertRollbackVersion(version: unknown): number {
  return configurationHistoryService.assertRollbackVersion(version)
}
