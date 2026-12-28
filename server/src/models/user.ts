import mongoose from 'mongoose'

export const applicationRoles = [
  'application_admin',
  'developer',
  'auditor',
] as const
export const platformRoles = ['super_admin', ...applicationRoles] as const
export const userStatuses = ['active', 'inactive'] as const

export type ApplicationRole = (typeof applicationRoles)[number]
export type PlatformRole = (typeof platformRoles)[number]
export type UserStatus = (typeof userStatuses)[number]

export function isPlatformRole(value: unknown): value is PlatformRole {
  return platformRoles.some((role) => role === value)
}

export type PublicUser = {
  id: string
  name: string
  email: string
  role: PlatformRole
  status: UserStatus
}

export type UserDocument = mongoose.Document & {
  name: string
  email: string
  passwordHash: string
  sessionVersion: number
  passwordResetRequestedAt: Date | null
  role: PlatformRole
  status: UserStatus
  createdAt: Date
}

const userSchema = new mongoose.Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true },
    sessionVersion: { type: Number, required: true, default: 0 },
    passwordResetRequestedAt: { type: Date, default: null },
    role: { type: String, enum: platformRoles, required: true },
    status: { type: String, enum: userStatuses, required: true, default: 'active' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

export const User = mongoose.model<UserDocument>('User', userSchema)

export function toPublicUser(user: UserDocument): PublicUser {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
  }
}
