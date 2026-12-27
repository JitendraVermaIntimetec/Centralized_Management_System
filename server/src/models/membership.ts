import mongoose from 'mongoose'
import { applicationRoles, type ApplicationRole } from './user.js'

export type PublicMembership = {
  applicationId: string
  appCode: string
  applicationName: string
  role: ApplicationRole
}

export type MembershipDocument = mongoose.Document & {
  userId: mongoose.Types.ObjectId
  applicationId: mongoose.Types.ObjectId
  role: ApplicationRole
  createdBy: mongoose.Types.ObjectId
  createdAt: Date
}

const membershipSchema = new mongoose.Schema<MembershipDocument>(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    role: { type: String, enum: applicationRoles, required: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

membershipSchema.index({ userId: 1, applicationId: 1 }, { unique: true })

export const Membership = mongoose.model<MembershipDocument>(
  'Membership',
  membershipSchema,
)
