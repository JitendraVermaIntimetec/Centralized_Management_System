import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { passwordHasher } from '../src/auth/password.js'
import { passwordResetTokenIssuer } from '../src/auth/passwordResetToken.js'
import { HttpError } from '../src/http/errors.js'
import { mailComposer } from '../src/mail/mailComposer.js'
import { MailService } from '../src/mail/mailService.js'
import { RecordingMailTransport } from '../src/mail/recordingMailTransport.js'
import { PasswordResetToken } from '../src/models/passwordResetToken.js'
import { User } from '../src/models/user.js'
import { authService } from '../src/services/authService.js'
import {
  PasswordResetService,
  passwordResetRequestMessage,
} from '../src/services/passwordResetService.js'

const testDatabaseUri = 'mongodb://127.0.0.1:27017/cms-password-reset-test'

describe('password reset mail flow', () => {
  const recordingMailTransport = new RecordingMailTransport()
  const passwordResetService = new PasswordResetService(
    new MailService(recordingMailTransport, mailComposer),
  )

  before(async () => {
    await mongoose.connect(testDatabaseUri)
    await mongoose.connection.dropDatabase()
  })

  beforeEach(async () => {
    recordingMailTransport.clear()
    await PasswordResetToken.deleteMany({})
    await User.deleteMany({})
  })

  after(async () => {
    await mongoose.disconnect()
  })

  it('returns the same request path for an unknown email and sends no mail', async () => {
    await passwordResetService.requestReset('missing-user@example.com')

    assert.equal(recordingMailTransport.sentMessages.length, 0)
    assert.equal(
      passwordResetRequestMessage,
      'If that email is registered, a reset link has been sent.',
    )
  })

  it('emails a reset link for an active user and stores only the token hash', async () => {
    const user = await createActiveUser()

    await passwordResetService.requestReset(user.email)

    assert.equal(recordingMailTransport.sentMessages.length, 1)
    const message = recordingMailTransport.sentMessages[0]
    assert.equal(message?.to, user.email)
    assert.equal(message?.subject, 'Reset your CMS password')
    assert.match(message?.text ?? '', /reset-password\?token=/)
    assert.doesNotMatch(message?.text ?? '', /password1/)

    const rawToken = readTokenFromMessage(message?.text ?? '')
    const storedTokens = await PasswordResetToken.find({ userId: user._id })
    assert.equal(storedTokens.length, 1)
    assert.equal(
      storedTokens[0]?.tokenHash,
      passwordResetTokenIssuer.hash(rawToken),
    )
    assert.notEqual(storedTokens[0]?.tokenHash, rawToken)
  })

  it('does not email an inactive user', async () => {
    await User.create({
      name: 'Inactive User',
      email: 'inactive-reset@example.com',
      passwordHash: await passwordHasher.hash('password1'),
      role: 'developer',
      status: 'inactive',
    })

    await passwordResetService.requestReset('inactive-reset@example.com')

    assert.equal(recordingMailTransport.sentMessages.length, 0)
  })

  it('updates the password with a valid token and rejects reuse', async () => {
    const user = await createActiveUser()
    await passwordResetService.requestReset(user.email)
    const rawToken = readTokenFromMessage(
      recordingMailTransport.sentMessages[0]?.text ?? '',
    )

    await passwordResetService.resetPassword({
      token: rawToken,
      password: 'new-password',
    })

    const signedInUser = await authService.login({
      email: user.email,
      password: 'new-password',
    })
    assert.equal(signedInUser.email, user.email)

    await assert.rejects(
      () =>
        passwordResetService.resetPassword({
          token: rawToken,
          password: 'another-password',
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 400 &&
        error.message === 'This reset link is invalid or has expired.',
    )

    await assert.rejects(
      () =>
        authService.login({
          email: user.email,
          password: 'password1',
        }),
      (error: unknown) => error instanceof HttpError && error.statusCode === 401,
    )
  })

  it('rejects an expired reset token', async () => {
    const user = await createActiveUser()
    const rawToken = passwordResetTokenIssuer.create()
    await PasswordResetToken.create({
      userId: user._id,
      tokenHash: passwordResetTokenIssuer.hash(rawToken),
      expiresAt: new Date(Date.now() - 1000),
      usedAt: null,
    })

    await assert.rejects(
      () =>
        passwordResetService.resetPassword({
          token: rawToken,
          password: 'new-password',
        }),
      (error: unknown) =>
        error instanceof HttpError &&
        error.statusCode === 400 &&
        error.message === 'This reset link is invalid or has expired.',
    )
  })
})

async function createActiveUser() {
  return User.create({
    name: 'Reset User',
    email: 'reset-user@example.com',
    passwordHash: await passwordHasher.hash('password1'),
    role: 'developer',
    status: 'active',
  })
}

function readTokenFromMessage(text: string): string {
  const match = text.match(/token=([A-Za-z0-9_-]+)/)
  assert.ok(match?.[1])
  return match[1]
}
