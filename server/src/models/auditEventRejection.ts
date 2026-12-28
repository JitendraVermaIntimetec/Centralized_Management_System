import mongoose from 'mongoose'

export type AuditEventRejectionDocument = mongoose.Document & {
  applicationId: mongoose.Types.ObjectId
  eventId: string
  reason: string
  receivedAt: Date
}

const auditEventRejectionSchema = new mongoose.Schema<AuditEventRejectionDocument>(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    eventId: { type: String, required: false, default: '', trim: true },
    reason: { type: String, required: true, trim: true },
    receivedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: false },
)

auditEventRejectionSchema.index({ applicationId: 1, receivedAt: -1 })

export const AuditEventRejection = mongoose.model<AuditEventRejectionDocument>(
  'AuditEventRejection',
  auditEventRejectionSchema,
)
