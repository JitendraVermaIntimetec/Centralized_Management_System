import mongoose from 'mongoose'

export const shareGrantStatuses = ['active', 'inactive'] as const
export type ShareGrantStatus = (typeof shareGrantStatuses)[number]

export type PublicShareGrant = {
  id: string
  sourceApplicationId: string
  targetApplicationId: string
  targetAppCode: string
  targetApplicationName: string
  environmentId: string
  environmentName: string
  groupId: string | null
  groupName: string | null
  configurationIds: string[]
  status: ShareGrantStatus
  createdAt: string
}

export type ConfigurationShareGrantDocument = mongoose.Document & {
  sourceApplicationId: mongoose.Types.ObjectId
  targetApplicationId: mongoose.Types.ObjectId
  environmentId: mongoose.Types.ObjectId
  groupId: mongoose.Types.ObjectId | null
  configurationIds: mongoose.Types.ObjectId[]
  scopeKey: string
  grantedBy: mongoose.Types.ObjectId
  status: ShareGrantStatus
  createdAt: Date
}

const configurationShareGrantSchema =
  new mongoose.Schema<ConfigurationShareGrantDocument>(
    {
      sourceApplicationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Application',
        required: true,
      },
      targetApplicationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Application',
        required: true,
      },
      environmentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Environment',
        required: true,
      },
      groupId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ConfigurationGroup',
        default: null,
      },
      configurationIds: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Configuration',
        },
      ],
      scopeKey: {
        type: String,
        required: true,
      },
      grantedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
      status: {
        type: String,
        enum: shareGrantStatuses,
        required: true,
        default: 'active',
      },
    },
    { timestamps: { createdAt: true, updatedAt: false } },
  )

configurationShareGrantSchema.pre('validate', function setScopeKey() {
  this.scopeKey = grantScopeKey(this.groupId, this.configurationIds)
})

configurationShareGrantSchema.index({
  sourceApplicationId: 1,
  targetApplicationId: 1,
  environmentId: 1,
})
configurationShareGrantSchema.index({ targetApplicationId: 1, status: 1 })
configurationShareGrantSchema.index(
  {
    sourceApplicationId: 1,
    targetApplicationId: 1,
    environmentId: 1,
    scopeKey: 1,
  },
  {
    unique: true,
    partialFilterExpression: { status: 'active' },
  },
)

export const ConfigurationShareGrant =
  mongoose.model<ConfigurationShareGrantDocument>(
    'ConfigurationShareGrant',
    configurationShareGrantSchema,
  )

export function grantScopeKey(
  groupId: unknown,
  configurationIds: unknown[],
): string {
  if (groupId) {
    return `group:${String(groupId)}`
  }

  return `keys:${configurationIds.map((id) => String(id)).sort().join(',')}`
}
