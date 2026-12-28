import type { Types } from 'mongoose'
import { HttpError } from '../http/errors.js'
import { isDuplicateKeyError, isObjectId } from '../http/objectId.js'
import {
  ConfigurationGroup,
  toPublicConfigurationGroup,
  type ConfigurationGroupDocument,
  type PublicConfigurationGroup,
} from '../models/configurationGroup.js'

type ApplicationId = Types.ObjectId | string

export async function listConfigurationGroups(
  applicationId: ApplicationId,
): Promise<PublicConfigurationGroup[]> {
  const groups = await ConfigurationGroup.find({ applicationId }).sort({
    name: 1,
  })
  return groups.map(toPublicConfigurationGroup)
}

export async function createConfigurationGroup(
  applicationId: ApplicationId,
  input: { name: string; description?: string },
): Promise<PublicConfigurationGroup> {
  try {
    const group = await ConfigurationGroup.create({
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

export async function findActiveGroupOrThrow(
  applicationId: string,
  groupId: string,
): Promise<ConfigurationGroupDocument> {
  if (!isObjectId(groupId)) {
    throw new HttpError(400, 'Enter a valid group id.')
  }

  const group = await ConfigurationGroup.findOne({
    _id: groupId,
    applicationId,
  })
  if (!group) {
    throw new HttpError(404, 'Configuration group was not found.')
  }
  if (group.status !== 'active') {
    throw new HttpError(409, 'This configuration group is inactive.')
  }

  return group
}

export async function loadGroupNames(
  applicationId: ApplicationId,
): Promise<Map<string, string>> {
  const groups = await ConfigurationGroup.find({ applicationId })
  return new Map(groups.map((group) => [String(group._id), group.name]))
}

export function groupNameFor(
  groupId: unknown,
  groupNames: Map<string, string>,
): string {
  return groupNames.get(String(groupId)) ?? ''
}
