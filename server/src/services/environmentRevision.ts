import { ConfigurationShareGrant } from '../models/configurationShareGrant.js'
import { Environment } from '../models/environment.js'

export async function bumpEnvironmentConfigurationRevision(
  environmentId: string,
): Promise<void> {
  await Environment.updateOne(
    { _id: environmentId },
    { $inc: { configurationRevision: 1 } },
  )
}

export async function bumpPublishedEnvironmentRevisions(
  sourceApplicationId: string,
  sourceEnvironmentId: string,
): Promise<void> {
  await bumpEnvironmentConfigurationRevision(sourceEnvironmentId)
  await bumpSharedTargetEnvironmentRevisions(
    sourceApplicationId,
    sourceEnvironmentId,
  )
}

export async function bumpSharedTargetEnvironmentRevisions(
  sourceApplicationId: string,
  sourceEnvironmentId: string,
): Promise<void> {
  const sourceEnvironment = await Environment.findById(sourceEnvironmentId)
  if (!sourceEnvironment) {
    return
  }

  const grants = await ConfigurationShareGrant.find({
    sourceApplicationId,
    environmentId: sourceEnvironmentId,
    status: 'active',
  }).select('targetApplicationId')
  const targetApplicationIds = [
    ...new Set(grants.map((grant) => String(grant.targetApplicationId))),
  ]
  if (targetApplicationIds.length === 0) {
    return
  }

  await Environment.updateMany(
    {
      applicationId: { $in: targetApplicationIds },
      name: sourceEnvironment.name,
    },
    { $inc: { configurationRevision: 1 } },
  )
}

export async function bumpTargetEnvironmentRevisionForGrant(grant: {
  targetApplicationId: unknown
  environmentId: unknown
}): Promise<void> {
  const sourceEnvironment = await Environment.findById(
    String(grant.environmentId),
  )
  if (!sourceEnvironment) {
    return
  }

  await Environment.updateOne(
    {
      applicationId: String(grant.targetApplicationId),
      name: sourceEnvironment.name,
    },
    { $inc: { configurationRevision: 1 } },
  )
}
