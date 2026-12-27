import { Membership } from '../models/membership.js'
import type { ApplicationRole } from '../models/user.js'
import type { DocumentId } from './ids.js'

export class MembershipRepository {
  findAll() {
    return Membership.find()
  }

  findByUserId(userId: string) {
    return Membership.find({ userId })
  }

  findOne(userId: string, applicationId: DocumentId) {
    return Membership.findOne({ userId, applicationId })
  }

  create(input: {
    userId: DocumentId
    applicationId: DocumentId
    role: ApplicationRole
    createdBy: string | undefined
  }) {
    return Membership.create(input)
  }
}

export const membershipRepository = new MembershipRepository()
