import { storeConfigurationValue } from '../auth/configurationEncryption.js'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError, isObjectId } from '../http/objectId.js'
import {
  Configuration,
  toPublicConfiguration,
  type ConfigurationDataType,
  type ConfigurationDocument,
  type ConfigurationStatus,
  type PublicConfiguration,
} from '../models/configuration.js'
import { ConfigurationVersion } from '../models/configurationVersion.js'
import { Environment } from '../models/environment.js'
import type { PublicUser } from '../models/user.js'
import {
  loadApplicationAccess,
  type ApplicationAccess,
} from './applicationAccess.js'
import {
  findActiveGroupOrThrow,
  groupNameFor,
  loadGroupNames,
} from './configurationGroups.js'
import {
  normalizeChangeReason,
  parseConfigurationKey,
  parseConfigurationValue,
} from './configurationValue.js'
import { recordConfigurationVersion } from './configurationVersions.js'
import { bumpPublishedEnvironmentRevisions } from './environmentRevision.js'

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

export async function listEnvironmentConfigurations(
  applicationId: string,
  environmentId: string,
): Promise<PublicConfiguration[]> {
  const environment = await findEnvironmentOrThrow(applicationId, environmentId)
  const configurations = await Configuration.find({
    applicationId,
    environmentId: environment._id,
  }).sort({ key: 1 })
  const groupNames = await loadGroupNames(applicationId)

  return configurations.map((configuration) =>
    toPublicConfiguration(
      configuration,
      groupNameFor(configuration.groupId, groupNames),
      false,
    ),
  )
}

export async function createEnvironmentConfiguration(
  applicationId: string,
  environmentId: string,
  createdBy: string,
  input: CreateConfigurationInput,
): Promise<PublicConfiguration> {
  const environment = await findEnvironmentOrThrow(applicationId, environmentId)
  const group = await findActiveGroupOrThrow(applicationId, input.groupId)
  const key = parseConfigurationKey(input.key)
  const value = parseConfigurationValue(input.dataType, input.value)
  const storedValue = storeConfigurationValue(input.dataType, value)
  const changeReason = normalizeChangeReason(
    input.changeReason,
    'Initial publish',
  )

  try {
    const configuration = await Configuration.create({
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
      await recordConfigurationVersion({
        configurationId: configuration._id,
        version: 1,
        value: storedValue,
        changeReason,
        createdBy,
      })
    } catch (error) {
      await Configuration.deleteOne({ _id: configuration._id })
      throw error
    }

    await bumpPublishedEnvironmentRevisions(
      applicationId,
      String(environment._id),
    )
    return toPublicConfiguration(configuration, group.name, false)
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new HttpError(
        409,
        'This key already exists in the selected group and environment.',
      )
    }
    throw error
  }
}

export async function updateConfigurationForUser(
  user: PublicUser,
  configurationId: string,
  input: UpdateConfigurationInput,
): Promise<PublicConfiguration> {
  const configuration = await loadWritableConfiguration(user, configurationId)
  assertConfigurationCanBeUpdated(configuration.status)

  if (input.value === undefined && input.description === undefined) {
    throw new HttpError(400, 'Provide a value or description to update.')
  }

  if (input.value === undefined) {
    configuration.description = input.description ?? configuration.description
    await configuration.save()
    return presentConfiguration(configuration)
  }

  const nextValue = parseConfigurationValue(configuration.dataType, input.value)
  const updatedConfiguration = await publishStoredConfigurationValue(
    configuration,
    storeConfigurationValue(configuration.dataType, nextValue),
    normalizeChangeReason(input.changeReason, 'Configuration updated'),
    user.id,
    input.description,
  )
  await bumpPublishedEnvironmentRevisions(
    String(updatedConfiguration.applicationId),
    String(updatedConfiguration.environmentId),
  )
  return presentConfiguration(updatedConfiguration)
}

export async function getConfigurationForUser(
  user: PublicUser,
  configurationId: string,
): Promise<{ configuration: PublicConfiguration; canWrite: boolean }> {
  const { configuration, access } = await loadReadableConfiguration(
    user,
    configurationId,
  )

  return {
    configuration: await presentConfiguration(configuration),
    canWrite: access.canWrite,
  }
}

export async function loadReadableConfiguration(
  user: PublicUser,
  configurationId: string,
): Promise<{
  configuration: ConfigurationDocument
  access: ApplicationAccess
}> {
  const configuration = await findConfigurationOrThrow(configurationId)
  const access = await loadApplicationAccess(
    user,
    String(configuration.applicationId),
    'read',
  )
  return { configuration, access }
}

export async function rollbackConfigurationForUser(
  user: PublicUser,
  configurationId: string,
  versionNumber: number,
  changeReason: string | undefined,
): Promise<PublicConfiguration> {
  const configuration = await loadWritableConfiguration(user, configurationId)
  assertConfigurationCanBeUpdated(configuration.status)

  if (versionNumber === configuration.currentVersion) {
    throw new HttpError(409, 'This version is already current.')
  }

  const historicalVersion = await ConfigurationVersion.findOne({
    configurationId: configuration._id,
    version: versionNumber,
  })
  if (!historicalVersion) {
    throw new HttpError(404, 'Configuration version was not found.')
  }

  const restoredConfiguration = await publishStoredConfigurationValue(
    configuration,
    historicalVersion.value,
    normalizeChangeReason(
      changeReason,
      `Rolled back to version ${versionNumber}`,
    ),
    user.id,
  )
  await bumpPublishedEnvironmentRevisions(
    String(restoredConfiguration.applicationId),
    String(restoredConfiguration.environmentId),
  )
  return presentConfiguration(restoredConfiguration)
}

export async function updateConfigurationStatusForUser(
  user: PublicUser,
  configurationId: string,
  status: ConfigurationStatus,
): Promise<PublicConfiguration> {
  const configuration = await loadWritableConfiguration(user, configurationId)
  if (configuration.status !== status) {
    configuration.status = status
    await configuration.save()
    await bumpPublishedEnvironmentRevisions(
      String(configuration.applicationId),
      String(configuration.environmentId),
    )
  }

  return presentConfiguration(configuration)
}

export function assertConfigurationCanBeUpdated(
  status: ConfigurationStatus,
): void {
  if (status !== 'active') {
    throw new HttpError(409, 'An inactive configuration cannot be updated.')
  }
}

async function loadWritableConfiguration(
  user: PublicUser,
  configurationId: string,
): Promise<ConfigurationDocument> {
  const configuration = await findConfigurationOrThrow(configurationId)
  await loadApplicationAccess(
    user,
    String(configuration.applicationId),
    'write',
  )
  return configuration
}

async function publishStoredConfigurationValue(
  configuration: ConfigurationDocument,
  storedValue: unknown,
  changeReason: string,
  createdBy: string,
  description?: string,
): Promise<ConfigurationDocument> {
  const previousVersion = configuration.currentVersion
  const previousValue = configuration.currentValue
  const nextVersion = previousVersion + 1

  const updatedConfiguration = await Configuration.findOneAndUpdate(
    {
      _id: configuration._id,
      currentVersion: previousVersion,
      status: 'active',
    },
    {
      $set: {
        currentValue: storedValue,
        currentVersion: nextVersion,
        ...(description !== undefined ? { description } : {}),
      },
    },
    { returnDocument: 'after' },
  )
  if (!updatedConfiguration) {
    throw new HttpError(
      409,
      'This configuration changed. Reload and try again.',
    )
  }

  try {
    await recordConfigurationVersion({
      configurationId: updatedConfiguration._id,
      version: nextVersion,
      value: storedValue,
      changeReason,
      createdBy,
    })
  } catch (error) {
    await Configuration.updateOne(
      {
        _id: updatedConfiguration._id,
        currentVersion: nextVersion,
      },
      {
        $set: {
          currentValue: previousValue,
          currentVersion: previousVersion,
        },
      },
    )
    throw error
  }

  return updatedConfiguration
}

async function presentConfiguration(
  configuration: ConfigurationDocument,
): Promise<PublicConfiguration> {
  const groupNames = await loadGroupNames(configuration.applicationId)
  return toPublicConfiguration(
    configuration,
    groupNameFor(configuration.groupId, groupNames),
    false,
  )
}

async function findConfigurationOrThrow(
  configurationId: string,
): Promise<ConfigurationDocument> {
  if (!isObjectId(configurationId)) {
    throw new HttpError(400, 'Enter a valid configuration id.')
  }

  const configuration = await Configuration.findById(configurationId)
  if (!configuration) {
    throw new HttpError(404, 'Configuration was not found.')
  }

  return configuration
}

async function findEnvironmentOrThrow(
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

