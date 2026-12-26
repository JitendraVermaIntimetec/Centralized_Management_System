import mongoose from 'mongoose'
import type { ConfigurationValue } from './configuration.js'

export type PublicConfigurationVersion = {
  id: string
  configurationId: string
  version: number
  value: ConfigurationValue | null
  changeReason: string
  createdBy: string
  createdByName: string
  createdAt: string
}

export type ConfigurationVersionDocument = mongoose.Document & {
  configurationId: mongoose.Types.ObjectId
  version: number
  value: ConfigurationValue
  changeReason: string
  createdBy: mongoose.Types.ObjectId
  createdAt: Date
}

const configurationVersionSchema =
  new mongoose.Schema<ConfigurationVersionDocument>(
    {
      configurationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Configuration',
        required: true,
      },
      version: { type: Number, required: true },
      value: { type: mongoose.Schema.Types.Mixed, required: true },
      changeReason: { type: String, required: true, default: '', trim: true },
      createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    },
    { timestamps: { createdAt: true, updatedAt: false } },
  )

configurationVersionSchema.index(
  { configurationId: 1, version: 1 },
  { unique: true },
)

export const ConfigurationVersion =
  mongoose.model<ConfigurationVersionDocument>(
    'ConfigurationVersion',
    configurationVersionSchema,
  )

export function toPublicConfigurationVersion(
  version: ConfigurationVersionDocument,
  createdByName: string,
  isSecret: boolean,
): PublicConfigurationVersion {
  return {
    id: String(version._id),
    configurationId: String(version.configurationId),
    version: version.version,
    value: isSecret ? null : version.value,
    changeReason: version.changeReason,
    createdBy: String(version.createdBy),
    createdByName,
    createdAt: version.createdAt.toISOString(),
  }
}
