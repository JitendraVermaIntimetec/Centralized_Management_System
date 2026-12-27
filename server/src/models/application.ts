import mongoose from 'mongoose'

export const applicationStatuses = ['active', 'inactive'] as const
export type ApplicationStatus = (typeof applicationStatuses)[number]

export type PublicApplication = {
  id: string
  appCode: string
  name: string
  description: string
  status: ApplicationStatus
  createdAt: string
}

export type ApplicationDocument = mongoose.Document & {
  appCode: string
  name: string
  description: string
  status: ApplicationStatus
  createdBy: mongoose.Types.ObjectId
  createdAt: Date
}

const applicationSchema = new mongoose.Schema<ApplicationDocument>(
  {
    appCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, default: '', trim: true },
    status: {
      type: String,
      enum: applicationStatuses,
      required: true,
      default: 'active',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

export const Application = mongoose.model<ApplicationDocument>(
  'Application',
  applicationSchema,
)

export function toPublicApplication(
  application: ApplicationDocument,
): PublicApplication {
  return {
    id: String(application._id),
    appCode: application.appCode,
    name: application.name,
    description: application.description,
    status: application.status,
    createdAt: application.createdAt.toISOString(),
  }
}
