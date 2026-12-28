import { environmentRepository } from '../repositories/environmentRepository.js'
import { shareGrantRepository } from '../repositories/shareGrantRepository.js'

export class EnvironmentRevisionService {
  async bumpEnvironmentConfigurationRevision(
    environmentId: string,
  ): Promise<void> {
    await environmentRepository.bumpConfigurationRevision(environmentId)
  }

  async bumpPublishedEnvironmentRevisions(
    sourceApplicationId: string,
    sourceEnvironmentId: string,
  ): Promise<void> {
    await this.bumpEnvironmentConfigurationRevision(sourceEnvironmentId)
    await this.bumpSharedTargetEnvironmentRevisions(
      sourceApplicationId,
      sourceEnvironmentId,
    )
  }

  async bumpSharedTargetEnvironmentRevisions(
    sourceApplicationId: string,
    sourceEnvironmentId: string,
  ): Promise<void> {
    const sourceEnvironment = await environmentRepository.findById(
      sourceEnvironmentId,
    )
    if (!sourceEnvironment) {
      return
    }

    const grants = await shareGrantRepository.findActiveTargetIds(
      sourceApplicationId,
      sourceEnvironmentId,
    )
    const targetApplicationIds = [
      ...new Set(grants.map((grant) => String(grant.targetApplicationId))),
    ]
    if (targetApplicationIds.length === 0) {
      return
    }

    await environmentRepository.bumpRevisionsForApplicationsNamed(
      targetApplicationIds,
      sourceEnvironment.name,
    )
  }

  async bumpTargetEnvironmentRevisionForGrant(grant: {
    targetApplicationId: unknown
    environmentId: unknown
  }): Promise<void> {
    const sourceEnvironment = await environmentRepository.findById(
      String(grant.environmentId),
    )
    if (!sourceEnvironment) {
      return
    }

    await environmentRepository.bumpRevisionForApplicationNamed(
      String(grant.targetApplicationId),
      sourceEnvironment.name,
    )
  }
}

export const environmentRevisionService = new EnvironmentRevisionService()

export function bumpEnvironmentConfigurationRevision(
  environmentId: string,
): Promise<void> {
  return environmentRevisionService.bumpEnvironmentConfigurationRevision(
    environmentId,
  )
}

export function bumpPublishedEnvironmentRevisions(
  sourceApplicationId: string,
  sourceEnvironmentId: string,
): Promise<void> {
  return environmentRevisionService.bumpPublishedEnvironmentRevisions(
    sourceApplicationId,
    sourceEnvironmentId,
  )
}

export function bumpSharedTargetEnvironmentRevisions(
  sourceApplicationId: string,
  sourceEnvironmentId: string,
): Promise<void> {
  return environmentRevisionService.bumpSharedTargetEnvironmentRevisions(
    sourceApplicationId,
    sourceEnvironmentId,
  )
}

export function bumpTargetEnvironmentRevisionForGrant(grant: {
  targetApplicationId: unknown
  environmentId: unknown
}): Promise<void> {
  return environmentRevisionService.bumpTargetEnvironmentRevisionForGrant(grant)
}
