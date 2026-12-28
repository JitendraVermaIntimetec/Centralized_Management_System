import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { after, before, beforeEach, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { app } from '../src/app.js'
import { passwordHasher } from '../src/auth/password.js'
import { passwordResetTokenIssuer } from '../src/auth/passwordResetToken.js'
import { env, readMailTransport } from '../src/config/env.js'
import { HttpError } from '../src/http/errors.js'
import { mailComposer } from '../src/mail/mailComposer.js'
import { MailService } from '../src/mail/mailService.js'
import { AuditEvent } from '../src/models/auditEvent.js'
import { PasswordResetToken } from '../src/models/passwordResetToken.js'
import { User } from '../src/models/user.js'
import {
  PasswordResetService,
  passwordResetService as routePasswordResetService,
} from '../src/services/passwordResetService.js'
import { RecordingMailTransport } from './recordingMailTransport.js'

const testDatabaseUri = 'mongodb://127.0.0.1:27017/cms-password-reset-test'

describe('mail transport configuration', () => {
  it('allows the console transport only in development and test', () => {
    assert.equal(readMailTransport('console', 'development'), 'console')
    assert.equal(readMailTransport(undefined, 'test'), 'console')
    assert.equal(readMailTransport('smtp', 'production'), 'smtp')
    assert.throws(() => readMailTransport('console', 'production'))
    assert.throws(() => readMailTransport(undefined, 'production'))
  })

  it('rejects an unknown mail transport', () => {
    assert.throws(() => readMailTransport('smpt', 'development'))
  })
})

describe('password reset mail flow', () => {
  const recordingMailTransport = new RecordingMailTransport()
  const passwordResetService = new PasswordResetService(
    new MailService(recordingMailTransport, mailComposer),
  )
  let server: Server
  let baseUrl = ''

  before(async () => {
    await mongoose.connect(testDatabaseUri)
    await mongoose.connection.dropDatabase()
    server = createServer(app)
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve())
    })
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('Test server did not bind a TCP port.')
    }
    baseUrl = `http://127.0.0.1:${address.port}`
  })

  beforeEach(async () => {
    recordingMailTransport.clear()
    await PasswordResetToken.deleteMany({})
    await User.deleteMany({})
    await AuditEvent.deleteMany({})
  })

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
    await mongoose.disconnect()
  })

  function post(path: string, body: unknown) {
    return fetch(`${baseUrl}/api/v1/auth${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  }

  function currentUserStatus(cookie: string) {
    return fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: cookie },
    }).then((response) => response.status)
  }

  it('returns the same response for known and unknown emails without waiting for mail', { timeout: 10_000 }, async (context) => {
    const user = await createActiveUser()
    let releaseMail = () => {}
    const mailGate = new Promise<void>((resolve) => {
      releaseMail = resolve
    })
    const pendingRequests: Promise<void>[] = []
    context.mock.method(
      routePasswordResetService,
      'requestReset',
      (email: string) => {
        const pending = mailGate.then(() =>
          passwordResetService.requestReset(email),
        )
        pendingRequests.push(pending)
        return pending
      },
    )

    try {
      const known = await post('/forgot-password', { email: user.email })
      const unknown = await post('/forgot-password', {
        email: 'missing-user@example.com',
      })

      assert.equal(known.status, 200)
      assert.equal(unknown.status, known.status)
      assert.deepEqual(await unknown.json(), await known.json())
      assert.equal(recordingMailTransport.sentMessages.length, 0)
    } finally {
      releaseMail()
      await Promise.all(pendingRequests)
    }
    assert.deepEqual(
      recordingMailTransport.sentMessages.map((message) => message.to),
      [user.email],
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

  it('keeps the existing link during the per-account cooldown', async () => {
    const user = await createActiveUser()

    await Promise.all([
      passwordResetService.requestReset(user.email),
      passwordResetService.requestReset(user.email),
    ])

    assert.equal(recordingMailTransport.sentMessages.length, 1)
    assert.equal(
      await PasswordResetToken.countDocuments({ userId: user._id, usedAt: null }),
      1,
    )

    await User.updateOne(
      { _id: user._id },
      {
        passwordResetRequestedAt: new Date(
          Date.now() - env.passwordResetCooldownMs,
        ),
      },
    )
    await passwordResetService.requestReset(user.email)

    assert.equal(recordingMailTransport.sentMessages.length, 2)
    assert.equal(
      await PasswordResetToken.countDocuments({ userId: user._id, usedAt: null }),
      1,
    )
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

    const resetEvent = await AuditEvent.findOne({
      action: 'PASSWORD_RESET',
      'entity.id': String(user._id),
    })
    assert.equal(resetEvent?.category, 'AUTHENTICATION')
    assert.equal(JSON.stringify(resetEvent).includes('new-password'), false)

    const signedIn = await post('/login', {
      email: user.email,
      password: 'new-password',
    })
    assert.equal(signedIn.status, 200)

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

    const oldPassword = await post('/login', {
      email: user.email,
      password: 'password1',
    })
    assert.equal(oldPassword.status, 401)
  })

  it('rejects sessions issued before a password reset', async () => {
    const user = await createActiveUser()
    const oldSession = sessionCookie(
      await post('/login', { email: user.email, password: 'password1' }),
    )
    assert.equal(await currentUserStatus(oldSession), 200)

    await passwordResetService.requestReset(user.email)
    const reset = await post('/reset-password', {
      token: readTokenFromMessage(
        recordingMailTransport.sentMessages[0]?.text ?? '',
      ),
      password: 'new-password',
    })
    assert.equal(reset.status, 200)

    assert.equal(await currentUserStatus(oldSession), 401)
    const newSession = sessionCookie(
      await post('/login', { email: user.email, password: 'new-password' }),
    )
    assert.equal(await currentUserStatus(newSession), 200)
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

  it('limits forgot-password and reset-password requests separately', async () => {
    const statuses: number[] = []
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await post('/forgot-password', {
        email: 'missing-user@example.com',
      })
      statuses.push(response.status)
    }
    assert.equal(statuses.at(-1), 429)

    const reset = await post('/reset-password', {
      token: 'unknown-token',
      password: 'new-password',
    })
    assert.equal(reset.status, 400)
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

function sessionCookie(response: Response): string {
  assert.equal(response.status, 200)
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

function readTokenFromMessage(text: string): string {
  const match = text.match(/token=([A-Za-z0-9_-]+)/)
  assert.ok(match?.[1])
  return match[1]
}
