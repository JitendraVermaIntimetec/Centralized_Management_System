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

export class ConfigurationHistoryService {
  async listConfigurationVersionsForUser(
    user: PublicUser,
    configurationId: string,
  ): Promise<PublicConfigurationVersion[]> {
    const configuration = await configurationService.loadReadableConfiguration(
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
  ): Promise<ConfigurationHistorySearchResult[]> {
    if (!query.applicationId) {
      throw new HttpError(400, 'Select an application to search history.')
    }

    const access = await applicationAccessService.loadApplicationAccess(
      user,
      query.applicationId,
      'read',
    )
    const configurations = await configurationRepository.findSortedByCreatedAt(
      this.configurationSearchFilter(query),
    )
    if (configurations.length === 0) {
      return []
    }

    const versions = await configurationVersionRepository.find({
      configurationId: {
        $in: configurations.map((configuration) => configuration._id),
      },
      ...this.versionDateFilter(query),
    })
    const versionsByConfiguration = this.groupVersionsByConfiguration(versions)
    const matchingConfigurations = configurations
      .filter((configuration) =>
        this.configurationMatchesHistorySearch(
          configuration.key,
          versionsByConfiguration.get(String(configuration._id)) ?? [],
          query,
        ),
      )
      .slice(0, historySearchLimit)
    const [groupNames, environmentNames] = await Promise.all([
      configurationGroupService.loadGroupNames(query.applicationId),
      this.loadEnvironmentNames(query.applicationId),
    ])

    return matchingConfigurations.map((configuration) => ({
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
      value: configuration.isSecret ? null : configuration.currentValue,
      version: configuration.currentVersion,
      createdAt: configuration.createdAt.toISOString(),
    }))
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

  private groupVersionsByConfiguration(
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

  private configurationMatchesHistorySearch(
    key: string,
    changeReasons: string[],
    query: ConfigurationHistorySearchQuery,
  ): boolean {
    const hasDateFilter = Boolean(query.from || query.to)
    const matchesText =
      this.historyMatchesSearch(key, '', query.q) ||
      changeReasons.some((changeReason) =>
        this.historyMatchesSearch(key, changeReason, query.q),
      )

    if (!hasDateFilter) {
      return matchesText
    }

    return changeReasons.length > 0 && matchesText
  }

  private historyMatchesSearch(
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

  private versionDateFilter(query: ConfigurationHistorySearchQuery) {
    const createdAt: { $gte?: Date; $lte?: Date } = {}
    if (query.from) {
      createdAt.$gte = this.parseSearchDate(query.from, 'start')
    }
    if (query.to) {
      createdAt.$lte = this.parseSearchDate(query.to, 'end')
    }

    return Object.keys(createdAt).length > 0 ? { createdAt } : {}
  }

  private parseSearchDate(value: string, boundary: 'start' | 'end'): Date {
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) {
      throw new HttpError(400, 'Enter a valid history date.')
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(value) && boundary === 'end') {
      parsed.setUTCHours(23, 59, 59, 999)
    }

    return parsed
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
): Promise<ConfigurationHistorySearchResult[]> {
  return configurationHistoryService.searchConfigurationHistoryForUser(
    user,
    query,
  )
}

export function assertRollbackVersion(version: unknown): number {
  return configurationHistoryService.assertRollbackVersion(version)
}
