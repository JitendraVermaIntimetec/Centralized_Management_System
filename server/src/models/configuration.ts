import mongoose from 'mongoose'

export const configurationDataTypes = [
  'string',
  'number',
  'boolean',
  'json',
  'secret',
] as const
export const configurationStatuses = ['active', 'inactive'] as const

export type ConfigurationDataType = (typeof configurationDataTypes)[number]
export type ConfigurationStatus = (typeof configurationStatuses)[number]
export type ConfigurationValue = string | number | boolean | unknown

export type PublicConfiguration = {
  id: string
  applicationId: string
  environmentId: string
  groupId: string
  groupName: string
  key: string
  dataType: ConfigurationDataType
  isSecret: boolean
  description: string
  status: ConfigurationStatus
  value: ConfigurationValue | null
  version: number
  updatedAt: string
}

export type ConfigurationDocument = mongoose.Document & {
  applicationId: mongoose.Types.ObjectId
  environmentId: mongoose.Types.ObjectId
  groupId: mongoose.Types.ObjectId
  key: string
  dataType: ConfigurationDataType
  isSecret: boolean
  description: string
  status: ConfigurationStatus
  currentValue: ConfigurationValue
  currentVersion: number
  createdBy: mongoose.Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

const configurationSchema = new mongoose.Schema<ConfigurationDocument>(
  {
    applicationId: {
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
      required: true,
    },
    key: { type: String, required: true, trim: true },
    dataType: {
      type: String,
      enum: configurationDataTypes,
      required: true,
    },
    isSecret: { type: Boolean, required: true, default: false },
    description: { type: String, required: false, default: '', trim: true },
    status: {
      type: String,
      enum: configurationStatuses,
      required: true,
      default: 'active',
    },
    currentValue: { type: mongoose.Schema.Types.Mixed, required: true },
    currentVersion: { type: Number, required: true, default: 1 },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true },
)

configurationSchema.index(
  { applicationId: 1, environmentId: 1, groupId: 1, key: 1 },
  { unique: true },
)

export const Configuration = mongoose.model<ConfigurationDocument>(
  'Configuration',
  configurationSchema,
)

export function toPublicConfiguration(
  configuration: ConfigurationDocument,
  groupName: string,
  revealSecret: boolean,
): PublicConfiguration {
  const hideSecret = configuration.isSecret && !revealSecret

  return {
    id: String(configuration._id),
    applicationId: String(configuration.applicationId),
    environmentId: String(configuration.environmentId),
    groupId: String(configuration.groupId),
    groupName,
    key: configuration.key,
    dataType: configuration.dataType,
    isSecret: configuration.isSecret,
    description: configuration.description,
    status: configuration.status,
    value: hideSecret ? null : configuration.currentValue,
    version: configuration.currentVersion,
    updatedAt: configuration.updatedAt.toISOString(),
  }
}
