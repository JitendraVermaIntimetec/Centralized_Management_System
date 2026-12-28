import { User } from '../models/user.js'
import type { ApplicationRole, PlatformRole } from '../models/user.js'
import type { DocumentId } from './ids.js'

export class UserRepository {
  count() {
    return User.countDocuments()
  }

  findById(userId: string) {
    return User.findById(userId)
  }

  findByEmail(email: string) {
    return User.findOne({ email: email.toLowerCase() })
  }

  findAllSortedByName() {
    return User.find().sort({ name: 1 })
  }

  findByIds(userIds: DocumentId[]) {
    return User.find({ _id: { $in: userIds } })
  }

  create(input: {
    name: string
    email: string
    passwordHash: string
    role: PlatformRole | ApplicationRole
    status: 'active'
  }) {
    return User.create(input)
  }

  replacePasswordAndRevokeSessions(userId: string, passwordHash: string) {
    return User.findByIdAndUpdate(userId, {
      $set: { passwordHash },
      $inc: { sessionVersion: 1 },
    })
  }

  claimPasswordResetRequest(
    userId: DocumentId,
    requestedAt: Date,
    cooldownStartedAt: Date,
  ) {
    return User.findOneAndUpdate(
      {
        _id: userId,
        $or: [
          { passwordResetRequestedAt: null },
          { passwordResetRequestedAt: { $lte: cooldownStartedAt } },
        ],
      },
      { passwordResetRequestedAt: requestedAt },
    )
  }
}

export const userRepository = new UserRepository()
