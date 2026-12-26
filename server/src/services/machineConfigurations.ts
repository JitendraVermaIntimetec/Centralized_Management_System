import { revealConfigurationValue } from '../auth/configurationEncryption.js'
import { HttpError } from '../http/errors.js'
import type { AuthenticatedCredential } from '../middleware/requireApplicationCredential.js'
import { Application } from '../models/application.js'
import { Configuration } from '../models/configuration.js'
import { ConfigurationGroup } from '../models/configurationGroup.js'
import { Environment } from '../models/environment.js'
import { loadSharedMachineConfigurations } from './configurationShareGrants.js'

export type MachineConfigurationSnapshot = {
  application: string
  environment: string
  version: number
  configurations: Record<string, unknown>
  groups: Record<string, Record<string, unknown>>
  shared: SharedMachineSnapshot[]
}

export type SharedMachineSnapshot = {
  application: string
  configurations: Record<string, unknown>
  groups: Record<string, Record<string, unknown>>
}

export type MachineGroupRecord = {
  id: string
  name: string
}

export type MachineConfigurationRecord = {
  key: string
  groupId: string
  dataType: string
  currentValue: unknown
}

export async function retrieveMachineConfigurations(
  credential: AuthenticatedCredential,
  appCode: string,
  environmentName: string,
): Promise<MachineConfigurationSnapshot> {
  const application = await Application.findOne({ appCode })
  assertCredentialCanReadApplication(credential, application)

  const environment = await Environment.findOne({
    applicationId: application._id,
    name: environmentName,
    status: 'active',
  })
  assertCredentialCanReadEnvironment(credential, environment)

  const activeGroups = await ConfigurationGroup.find({
    applicationId: application._id,
    status: 'active',
  }).sort({ name: 1 })
  const configurations = await Configuration.find({
    applicationId: application._id,
    environmentId: environment._id,
    groupId: { $in: activeGroups.map((group) => group._id) },
    status: 'active',
  }).sort({ key: 1 })
  const sharedSnapshots = await loadSharedMachineConfigurations(
    String(application._id),
    environment.name,
  )
  const ownRevision = environment.configurationRevision ?? 0
  const sharedRevision = sharedSnapshots.reduce(
    (highest, snapshot) => Math.max(highest, snapshot.revision),
    ownRevision,
  )

  return {
    application: application.appCode,
    environment: environment.name,
    ...presentMachineConfigurations(
      activeGroups.map((group) => ({
        id: String(group._id),
        name: group.name,
      })),
      revealMachineConfigurations(configurations),
      sharedRevision,
    ),
    shared: sharedSnapshots.map((snapshot) => {
      const presented = presentMachineConfigurations(
        snapshot.groups,
        snapshot.configurations.map((configuration) => ({
          ...configuration,
          currentValue: revealConfigurationValue(
            configuration.dataType,
            configuration.currentValue,
          ),
        })),
        snapshot.revision,
      )

      return {
        application: snapshot.application,
        configurations: presented.configurations,
        groups: presented.groups,
      }
    }),
  }
}

function revealMachineConfigurations(
  configurations: Array<{
    key: string
    groupId: unknown
    dataType: string
    currentValue: unknown
  }>,
): MachineConfigurationRecord[] {
  return configurations.map((configuration) => ({
    key: configuration.key,
    groupId: String(configuration.groupId),
    dataType: configuration.dataType,
    currentValue: revealConfigurationValue(
      configuration.dataType,
      configuration.currentValue,
    ),
  }))
}

export function assertCredentialCanReadApplication(
  credential: AuthenticatedCredential,
  application: { _id: unknown; appCode: string } | null,
): asserts application is { _id: unknown; appCode: string } {
  if (!application || String(application._id) !== credential.applicationId) {
    throw new HttpError(403, 'This credential cannot read that application.')
  }
}

export function assertCredentialCanReadEnvironment(
  credential: AuthenticatedCredential,
  environment: { _id: unknown; name: string } | null,
): asserts environment is { _id: unknown; name: string } {
  if (
    !environment ||
    !credential.environmentIds.includes(String(environment._id))
  ) {
    throw new HttpError(403, 'This credential cannot read that environment.')
  }
}

export function presentMachineConfigurations(
  groups: MachineGroupRecord[],
  configurations: MachineConfigurationRecord[],
  revision: number,
): Pick<MachineConfigurationSnapshot, 'version' | 'configurations' | 'groups'> {
  const groupedValues: Record<string, Record<string, unknown>> = {}
  const flatValues: Record<string, unknown> = {}

  for (const group of groups) {
    groupedValues[group.name] = {}
  }

  const groupsById = new Map(groups.map((group) => [group.id, group]))

  for (const configuration of configurations) {
    const group = groupsById.get(configuration.groupId)
    if (!group) {
      continue
    }

    groupedValues[group.name][configuration.key] = configuration.currentValue
    flatValues[machineConfigurationKey(group.name, configuration.key)] =
      configuration.currentValue
  }

  return {
    version: revision,
    configurations: flatValues,
    groups: groupedValues,
  }
}

export function machineConfigurationKey(groupName: string, key: string): string {
  return `${groupName}.${key}`
}
