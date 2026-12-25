import mongoose from 'mongoose'

export const configurationGroupStatuses = ['active', 'inactive'] as const
export type ConfigurationGroupStatus =
  (typeof configurationGroupStatuses)[number]

export type PublicConfigurationGroup = {
  id: string
  applicationId: string
  name: string
  description: string
  status: ConfigurationGroupStatus
  createdAt: string
}

export type ConfigurationGroupDocument = mongoose.Document & {
  applicationId: mongoose.Types.ObjectId
  name: string
  description: string
  status: ConfigurationGroupStatus
  createdAt: Date
}

const configurationGroupSchema = new mongoose.Schema<ConfigurationGroupDocument>(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: false, default: '', trim: true },
    status: {
      type: String,
      enum: configurationGroupStatuses,
      required: true,
      default: 'active',
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

configurationGroupSchema.index({ applicationId: 1, name: 1 }, { unique: true })

export const ConfigurationGroup = mongoose.model<ConfigurationGroupDocument>(
  'ConfigurationGroup',
  configurationGroupSchema,
)

export function toPublicConfigurationGroup(
  group: ConfigurationGroupDocument,
): PublicConfigurationGroup {
  return {
    id: String(group._id),
    applicationId: String(group.applicationId),
    name: group.name,
    description: group.description,
    status: group.status,
    createdAt: group.createdAt.toISOString(),
  }
}
