import { revealConfigurationValue } from '../auth/configurationEncryption.js'
import { HttpError } from '../http/errors.js'
import type { AuthenticatedCredential } from '../middleware/requireApplicationCredential.js'
import { applicationRepository } from '../repositories/applicationRepository.js'
import { configurationGroupRepository } from '../repositories/configurationGroupRepository.js'
import { configurationRepository } from '../repositories/configurationRepository.js'
import { environmentRepository } from '../repositories/environmentRepository.js'
import { configurationShareGrantService } from './configurationShareGrants.js'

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

export class MachineConfigurationService {
  async retrieveMachineConfigurations(
    credential: AuthenticatedCredential,
    appCode: string,
    environmentName: string,
  ): Promise<MachineConfigurationSnapshot> {
    const application = await applicationRepository.findByAppCode(appCode)
    assertCredentialCanReadApplication(credential, application)

    const environment =
      await environmentRepository.findActiveByApplicationAndName(
        application._id,
        environmentName,
      )
    assertCredentialCanReadEnvironment(credential, environment)

    const activeGroups =
      await configurationGroupRepository.findActiveSortedByApplication(
        application._id,
      )
    const configurations = await configurationRepository.findActiveForMachineRead(
      {
        applicationId: application._id,
        environmentId: environment._id,
        groupIds: activeGroups.map((group) => group._id),
      },
    )
    const sharedSnapshots =
      await configurationShareGrantService.loadSharedMachineConfigurations(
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
      ...this.presentMachineConfigurations(
        activeGroups.map((group) => ({
          id: String(group._id),
          name: group.name,
        })),
        this.revealMachineConfigurations(configurations),
        sharedRevision,
      ),
      shared: sharedSnapshots.map((snapshot) => {
        const presented = this.presentMachineConfigurations(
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

  assertCredentialCanReadApplication(
    credential: AuthenticatedCredential,
    application: { _id: unknown; appCode: string } | null,
  ): asserts application is { _id: unknown; appCode: string } {
    if (!application || String(application._id) !== credential.applicationId) {
      throw new HttpError(403, 'This credential cannot read that application.')
    }
  }

  assertCredentialCanReadEnvironment(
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

  presentMachineConfigurations(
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
      flatValues[this.machineConfigurationKey(group.name, configuration.key)] =
        configuration.currentValue
    }

    return {
      version: revision,
      configurations: flatValues,
      groups: groupedValues,
    }
  }

  machineConfigurationKey(groupName: string, key: string): string {
    return `${groupName}.${key}`
  }

  private revealMachineConfigurations(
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
}

export const machineConfigurationService = new MachineConfigurationService()

export function retrieveMachineConfigurations(
  credential: AuthenticatedCredential,
  appCode: string,
  environmentName: string,
): Promise<MachineConfigurationSnapshot> {
  return machineConfigurationService.retrieveMachineConfigurations(
    credential,
    appCode,
    environmentName,
  )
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
  return machineConfigurationService.presentMachineConfigurations(
    groups,
    configurations,
    revision,
  )
}

export function machineConfigurationKey(groupName: string, key: string): string {
  return machineConfigurationService.machineConfigurationKey(groupName, key)
}
