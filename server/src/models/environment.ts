import mongoose from 'mongoose'

export const environmentStatuses = ['active', 'inactive'] as const
export type EnvironmentStatus = (typeof environmentStatuses)[number]

export type PublicEnvironment = {
  id: string
  applicationId: string
  name: string
  status: EnvironmentStatus
  createdAt: string
}

type EnvironmentDocument = mongoose.Document & {
  applicationId: mongoose.Types.ObjectId
  name: string
  status: EnvironmentStatus
  createdAt: Date
}

const environmentSchema = new mongoose.Schema<EnvironmentDocument>(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    name: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: environmentStatuses,
      required: true,
      default: 'active',
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

environmentSchema.index({ applicationId: 1, name: 1 }, { unique: true })

export const Environment = mongoose.model<EnvironmentDocument>(
  'Environment',
  environmentSchema,
)

export function toPublicEnvironment(
  environment: EnvironmentDocument,
): PublicEnvironment {
  return {
    id: String(environment._id),
    applicationId: String(environment.applicationId),
    name: environment.name,
    status: environment.status,
    createdAt: environment.createdAt.toISOString(),
  }
}
