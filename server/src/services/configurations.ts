import { storeConfigurationValue } from '../auth/configurationEncryption.js'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError, isObjectId } from '../http/objectId.js'
import {
  toPublicConfiguration,
  type ConfigurationDataType,
  type ConfigurationDocument,
  type ConfigurationStatus,
  type PublicConfiguration,
} from '../models/configuration.js'
import type { PublicUser } from '../models/user.js'
import { configurationRepository } from '../repositories/configurationRepository.js'
import { configurationVersionRepository } from '../repositories/configurationVersionRepository.js'
import { environmentRepository } from '../repositories/environmentRepository.js'
import {
  applicationAccessService,
  type ApplicationAccess,
} from './applicationAccess.js'
import { auditRecorder } from './auditRecorder.js'
import { configurationGroupService } from './configurationGroups.js'
import { configurationValueParser } from './configurationValue.js'
import { configurationVersionService } from './configurationVersions.js'
import { environmentRevisionService } from './environmentRevision.js'

export type CreateConfigurationInput = {
  groupId: string
  key: string
  dataType: ConfigurationDataType
  value: unknown
  description?: string
  changeReason?: string
}

export type UpdateConfigurationInput = {
  value?: unknown
  description?: string
  changeReason?: string
}

export class ConfigurationService {
  async listEnvironmentConfigurations(
    applicationId: string,
    environmentId: string,
  ): Promise<PublicConfiguration[]> {
    const environment = await this.findEnvironmentOrThrow(
      applicationId,
      environmentId,
    )
    const configurations = await configurationRepository.findByEnvironment(
      applicationId,
      environment._id,
    )
    const groupNames = await configurationGroupService.loadGroupNames(
      applicationId,
    )

    return configurations.map((configuration) =>
      toPublicConfiguration(
        configuration,
        configurationGroupService.groupNameFor(
          configuration.groupId,
          groupNames,
        ),
        false,
      ),
    )
  }

  async createEnvironmentConfiguration(
    applicationId: string,
    environmentId: string,
    createdBy: string,
    input: CreateConfigurationInput,
  ): Promise<PublicConfiguration> {
    const environment = await this.findEnvironmentOrThrow(
      applicationId,
      environmentId,
    )
    const group = await configurationGroupService.findActiveGroupOrThrow(
      applicationId,
      input.groupId,
    )
    const key = configurationValueParser.parseKey(input.key)
    const value = configurationValueParser.parseValue(input.dataType, input.value)
    const storedValue = storeConfigurationValue(input.dataType, value)
    const changeReason = configurationValueParser.normalizeChangeReason(
      input.changeReason,
      'Initial publish',
    )

    let configuration: ConfigurationDocument
    try {
      configuration = await configurationRepository.create({
        applicationId,
        environmentId: environment._id,
        groupId: group._id,
        key,
        dataType: input.dataType,
        isSecret: input.dataType === 'secret',
        description: input.description ?? '',
        status: 'active',
        currentValue: storedValue,
        currentVersion: 1,
        createdBy,
      })

      try {
        await configurationVersionService.recordConfigurationVersion({
          configurationId: configuration._id,
          version: 1,
          value: storedValue,
          changeReason,
          createdBy,
        })
      } catch (error) {
        await configurationRepository.deleteById(configuration._id)
        throw error
      }

      await environmentRevisionService.bumpPublishedEnvironmentRevisions(
        applicationId,
        String(environment._id),
      )
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new HttpError(
          409,
          'This key already exists in the selected group and environment.',
        )
      }
      throw error
    }

    await this.recordConfigurationEvent(
      configuration,
      createdBy,
      'CREATE',
      `Published configuration ${key}`,
      {
        key: { after: key },
        dataType: { after: input.dataType },
      },
    )
    return toPublicConfiguration(configuration, group.name, false)
  }

  async updateConfigurationForUser(
    user: PublicUser,
    configurationId: string,
    input: UpdateConfigurationInput,
  ): Promise<PublicConfiguration> {
    const configuration = await this.loadWritableConfiguration(
      user,
      configurationId,
    )
    this.assertConfigurationCanBeUpdated(configuration.status)

    if (input.value === undefined && input.description === undefined) {
      throw new HttpError(400, 'Provide a value or description to update.')
    }

    if (input.value === undefined) {
      const previousDescription = configuration.description
      configuration.description = input.description ?? configuration.description
      await configuration.save()
      await this.recordConfigurationEvent(
        configuration,
        user.id,
        'UPDATE',
        `Updated configuration ${configuration.key}`,
        {
          description: {
            before: previousDescription,
            after: configuration.description,
          },
        },
      )
      return this.presentConfiguration(configuration)
    }

    const nextValue = configurationValueParser.parseValue(
      configuration.dataType,
      input.value,
    )
    const updatedConfiguration = await this.publishStoredConfigurationValue(
      configuration,
      storeConfigurationValue(configuration.dataType, nextValue),
      configurationValueParser.normalizeChangeReason(
        input.changeReason,
        'Configuration updated',
      ),
      user.id,
      input.description,
    )
    await environmentRevisionService.bumpPublishedEnvironmentRevisions(
      String(updatedConfiguration.applicationId),
      String(updatedConfiguration.environmentId),
    )
    await this.recordConfigurationEvent(
      updatedConfiguration,
      user.id,
      'UPDATE',
      `Updated configuration ${updatedConfiguration.key}`,
      this.configurationValueChange(
        updatedConfiguration,
        configuration.currentVersion,
        updatedConfiguration.currentVersion,
      ),
    )
    return this.presentConfiguration(updatedConfiguration)
  }

  async getConfigurationForUser(
    user: PublicUser,
    configurationId: string,
  ): Promise<{ configuration: PublicConfiguration; canWrite: boolean }> {
    const { configuration, access } = await this.loadReadableConfiguration(
      user,
      configurationId,
    )

    return {
      configuration: await this.presentConfiguration(configuration),
      canWrite: access.canWrite,
    }
  }

  async loadReadableConfiguration(
    user: PublicUser,
    configurationId: string,
  ): Promise<{
    configuration: ConfigurationDocument
    access: ApplicationAccess
  }> {
    const configuration = await this.findConfigurationOrThrow(configurationId)
    const access = await applicationAccessService.loadApplicationAccess(
      user,
      String(configuration.applicationId),
      'read',
    )
    return { configuration, access }
  }

  async rollbackConfigurationForUser(
    user: PublicUser,
    configurationId: string,
    versionNumber: number,
    changeReason: string | undefined,
  ): Promise<PublicConfiguration> {
    const configuration = await this.loadWritableConfiguration(
      user,
      configurationId,
    )
    this.assertConfigurationCanBeUpdated(configuration.status)

    if (versionNumber === configuration.currentVersion) {
      throw new HttpError(409, 'This version is already current.')
    }

    const historicalVersion = await configurationVersionRepository.findOne(
      configuration._id,
      versionNumber,
    )
    if (!historicalVersion) {
      throw new HttpError(404, 'Configuration version was not found.')
    }

    const restoredConfiguration = await this.publishStoredConfigurationValue(
      configuration,
      historicalVersion.value,
      configurationValueParser.normalizeChangeReason(
        changeReason,
        `Rolled back to version ${versionNumber}`,
      ),
      user.id,
    )
    await environmentRevisionService.bumpPublishedEnvironmentRevisions(
      String(restoredConfiguration.applicationId),
      String(restoredConfiguration.environmentId),
    )
    await this.recordConfigurationEvent(
      restoredConfiguration,
      user.id,
      'ROLLBACK',
      `Rolled back configuration ${restoredConfiguration.key} to version ${versionNumber}`,
      {
        version: {
          before: configuration.currentVersion,
          after: restoredConfiguration.currentVersion,
        },
      },
    )
    return this.presentConfiguration(restoredConfiguration)
  }

  async updateConfigurationStatusForUser(
    user: PublicUser,
    configurationId: string,
    status: ConfigurationStatus,
  ): Promise<PublicConfiguration> {
    const configuration = await this.loadWritableConfiguration(
      user,
      configurationId,
    )
    if (configuration.status !== status) {
      configuration.status = status
      await configuration.save()
      await environmentRevisionService.bumpPublishedEnvironmentRevisions(
        String(configuration.applicationId),
        String(configuration.environmentId),
      )
    }

    return this.presentConfiguration(configuration)
  }

  assertConfigurationCanBeUpdated(status: ConfigurationStatus): void {
    if (status !== 'active') {
      throw new HttpError(409, 'An inactive configuration cannot be updated.')
    }
  }

  private async loadWritableConfiguration(
    user: PublicUser,
    configurationId: string,
  ): Promise<ConfigurationDocument> {
    const configuration = await this.findConfigurationOrThrow(configurationId)
    await applicationAccessService.loadApplicationAccess(
      user,
      String(configuration.applicationId),
      'write',
    )
    return configuration
  }

  private async publishStoredConfigurationValue(
    configuration: ConfigurationDocument,
    storedValue: unknown,
    changeReason: string,
    createdBy: string,
    description?: string,
  ): Promise<ConfigurationDocument> {
    const previousVersion = configuration.currentVersion
    const previousValue = configuration.currentValue
    const nextVersion = previousVersion + 1

    const updatedConfiguration =
      await configurationRepository.findOneAndUpdateCurrentValue({
        configurationId: configuration._id,
        currentVersion: previousVersion,
        storedValue,
        nextVersion,
        description,
      })
    if (!updatedConfiguration) {
      throw new HttpError(
        409,
        'This configuration changed. Reload and try again.',
      )
    }

    try {
      await configurationVersionService.recordConfigurationVersion({
        configurationId: updatedConfiguration._id,
        version: nextVersion,
        value: storedValue,
        changeReason,
        createdBy,
      })
    } catch (error) {
      await configurationRepository.restorePreviousValue({
        configurationId: updatedConfiguration._id,
        currentVersion: nextVersion,
        previousValue,
        previousVersion,
      })
      throw error
    }

    return updatedConfiguration
  }

  private async recordConfigurationEvent(
    configuration: ConfigurationDocument,
    actorId: string,
    action: string,
    summary: string,
    changes: Record<string, { before?: unknown; after?: unknown }>,
  ): Promise<void> {
    await auditRecorder.recordCmsAction({
      actorId,
      applicationId: String(configuration.applicationId),
      environmentId: String(configuration.environmentId),
      action,
      category: 'CONFIGURATION',
      entityType: 'CONFIGURATION',
      entityId: String(configuration._id),
      summary,
      changes,
    })
  }

  private configurationValueChange(
    configuration: ConfigurationDocument,
    previousVersion: number,
    nextVersion: number,
  ) {
    return {
      version: { before: previousVersion, after: nextVersion },
      value: configuration.isSecret
        ? { after: 'updated' }
        : { after: configuration.currentValue },
    }
  }

  private async presentConfiguration(
    configuration: ConfigurationDocument,
  ): Promise<PublicConfiguration> {
    const groupNames = await configurationGroupService.loadGroupNames(
      configuration.applicationId,
    )
    return toPublicConfiguration(
      configuration,
      configurationGroupService.groupNameFor(configuration.groupId, groupNames),
      false,
    )
  }

  private async findConfigurationOrThrow(
    configurationId: string,
  ): Promise<ConfigurationDocument> {
    if (!isObjectId(configurationId)) {
      throw new HttpError(400, 'Enter a valid configuration id.')
    }

    const configuration = await configurationRepository.findById(configurationId)
    if (!configuration) {
      throw new HttpError(404, 'Configuration was not found.')
    }

    return configuration
  }

  private async findEnvironmentOrThrow(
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
}

export const configurationService = new ConfigurationService()

export function listEnvironmentConfigurations(
  applicationId: string,
  environmentId: string,
): Promise<PublicConfiguration[]> {
  return configurationService.listEnvironmentConfigurations(
    applicationId,
    environmentId,
  )
}

export function createEnvironmentConfiguration(
  applicationId: string,
  environmentId: string,
  createdBy: string,
  input: CreateConfigurationInput,
): Promise<PublicConfiguration> {
  return configurationService.createEnvironmentConfiguration(
    applicationId,
    environmentId,
    createdBy,
    input,
  )
}

export function updateConfigurationForUser(
  user: PublicUser,
  configurationId: string,
  input: UpdateConfigurationInput,
): Promise<PublicConfiguration> {
  return configurationService.updateConfigurationForUser(
    user,
    configurationId,
    input,
  )
}

export function getConfigurationForUser(
  user: PublicUser,
  configurationId: string,
): Promise<{ configuration: PublicConfiguration; canWrite: boolean }> {
  return configurationService.getConfigurationForUser(user, configurationId)
}

export function loadReadableConfiguration(
  user: PublicUser,
  configurationId: string,
): Promise<{
  configuration: ConfigurationDocument
  access: ApplicationAccess
}> {
  return configurationService.loadReadableConfiguration(user, configurationId)
}

export function rollbackConfigurationForUser(
  user: PublicUser,
  configurationId: string,
  versionNumber: number,
  changeReason: string | undefined,
): Promise<PublicConfiguration> {
  return configurationService.rollbackConfigurationForUser(
    user,
    configurationId,
    versionNumber,
    changeReason,
  )
}

export function updateConfigurationStatusForUser(
  user: PublicUser,
  configurationId: string,
  status: ConfigurationStatus,
): Promise<PublicConfiguration> {
  return configurationService.updateConfigurationStatusForUser(
    user,
    configurationId,
    status,
  )
}

export function assertConfigurationCanBeUpdated(
  status: ConfigurationStatus,
): void {
  configurationService.assertConfigurationCanBeUpdated(status)
}
