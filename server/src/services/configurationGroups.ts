import type { Types } from 'mongoose'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError, isObjectId } from '../http/objectId.js'
import {
  toPublicConfigurationGroup,
  type ConfigurationGroupDocument,
  type PublicConfigurationGroup,
} from '../models/configurationGroup.js'
import { configurationGroupRepository } from '../repositories/configurationGroupRepository.js'

type ApplicationId = Types.ObjectId | string

export class ConfigurationGroupService {
  async listConfigurationGroups(
    applicationId: ApplicationId,
  ): Promise<PublicConfigurationGroup[]> {
    const groups =
      await configurationGroupRepository.findByApplication(applicationId)
    return groups.map(toPublicConfigurationGroup)
  }

  async createConfigurationGroup(
    applicationId: ApplicationId,
    input: { name: string; description?: string },
  ): Promise<PublicConfigurationGroup> {
    try {
      const group = await configurationGroupRepository.create({
        applicationId,
        name: input.name,
        description: input.description ?? '',
        status: 'active',
      })
      return toPublicConfigurationGroup(group)
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new HttpError(
          409,
          'A configuration group with this name already exists.',
        )
      }
      throw error
    }
  }

  async findActiveGroupOrThrow(
    applicationId: string,
    groupId: string,
  ): Promise<ConfigurationGroupDocument> {
    if (!isObjectId(groupId)) {
      throw new HttpError(400, 'Enter a valid group id.')
    }

    const group = await configurationGroupRepository.findOneForApplication(
      applicationId,
      groupId,
    )
    if (!group) {
      throw new HttpError(404, 'Configuration group was not found.')
    }
    if (group.status !== 'active') {
      throw new HttpError(409, 'This configuration group is inactive.')
    }

    return group
  }

  async loadGroupNames(
    applicationId: ApplicationId,
  ): Promise<Map<string, string>> {
    const groups =
      await configurationGroupRepository.findUnsortedByApplication(applicationId)
    return new Map(groups.map((group) => [String(group._id), group.name]))
  }

  groupNameFor(groupId: unknown, groupNames: Map<string, string>): string {
    return groupNames.get(String(groupId)) ?? ''
  }
}

export const configurationGroupService = new ConfigurationGroupService()

export function listConfigurationGroups(
  applicationId: ApplicationId,
): Promise<PublicConfigurationGroup[]> {
  return configurationGroupService.listConfigurationGroups(applicationId)
}

export function createConfigurationGroup(
  applicationId: ApplicationId,
  input: { name: string; description?: string },
): Promise<PublicConfigurationGroup> {
  return configurationGroupService.createConfigurationGroup(applicationId, input)
}

export function findActiveGroupOrThrow(
  applicationId: string,
  groupId: string,
): Promise<ConfigurationGroupDocument> {
  return configurationGroupService.findActiveGroupOrThrow(applicationId, groupId)
}

export function loadGroupNames(
  applicationId: ApplicationId,
): Promise<Map<string, string>> {
  return configurationGroupService.loadGroupNames(applicationId)
}

export function groupNameFor(
  groupId: unknown,
  groupNames: Map<string, string>,
): string {
  return configurationGroupService.groupNameFor(groupId, groupNames)
}
