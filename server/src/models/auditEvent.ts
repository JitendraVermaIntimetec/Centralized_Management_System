import mongoose from 'mongoose'

export const auditActorTypes = ['USER', 'SERVICE', 'SYSTEM'] as const
export const auditCategories = [
  'AUTHENTICATION',
  'CONFIGURATION',
  'USER_MANAGEMENT',
  'DATA_CHANGE',
  'ACCESS',
] as const

export type AuditActorType = (typeof auditActorTypes)[number]
export type AuditCategory = (typeof auditCategories)[number]

export type AuditActor = {
  id: string
  type: AuditActorType
}

export type AuditEntity = {
  type: string
  id: string
}

export type AuditContext = {
  requestId?: string
  sourceIp?: string
  userAgent?: string
}

export type PublicAuditEvent = {
  id: string
  eventId: string
  applicationId: string
  applicationName: string
  appCode: string
  environmentId: string
  environmentName: string
  actor: AuditActor
  action: string
  category: AuditCategory | ''
  entity: AuditEntity
  summary: string
  changes: Record<string, unknown>
  context: AuditContext
  eventTime: string
  receivedAt: string
}

export type AuditEventDocument = mongoose.Document & {
  eventId: string
  applicationId: mongoose.Types.ObjectId
  environmentId: mongoose.Types.ObjectId | null
  actor: AuditActor
  action: string
  category: AuditCategory | ''
  entity: AuditEntity
  summary: string
  changes: Record<string, unknown>
  context: AuditContext
  eventTime: Date
  receivedAt: Date
}

const auditEventSchema = new mongoose.Schema<AuditEventDocument>(
  {
    eventId: { type: String, required: true, trim: true },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    environmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Environment',
      default: null,
    },
    actor: {
      id: { type: String, required: true, trim: true },
      type: { type: String, enum: auditActorTypes, required: true },
    },
    action: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [...auditCategories, ''],
      required: true,
      default: '',
    },
    entity: {
      type: { type: String, required: true, trim: true },
      id: { type: String, required: true, trim: true },
    },
    summary: { type: String, required: true, default: '', trim: true },
    changes: { type: mongoose.Schema.Types.Mixed, required: true, default: {} },
    context: { type: mongoose.Schema.Types.Mixed, required: true, default: {} },
    eventTime: { type: Date, required: true },
    receivedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: false },
)

auditEventSchema.index({ applicationId: 1, eventId: 1 }, { unique: true })
auditEventSchema.index({ applicationId: 1, eventTime: -1 })
auditEventSchema.index({ 'actor.id': 1, eventTime: -1 })
auditEventSchema.index({ 'entity.type': 1, 'entity.id': 1, eventTime: -1 })
auditEventSchema.index({ action: 1, eventTime: -1 })
auditEventSchema.index({ 'context.requestId': 1 })

export const AuditEvent = mongoose.model<AuditEventDocument>(
  'AuditEvent',
  auditEventSchema,
)
