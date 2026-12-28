import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(currentDir, '../../..')

dotenv.config({ path: path.join(repoRoot, '.env') })

const exampleJwtSecret = 'replace-with-a-long-random-secret'
const developmentJwtSecret = 'development-only-jwt-secret'
const exampleEncryptionKey = 'replace-with-a-long-random-encryption-key'
const developmentEncryptionKey = 'development-only-configuration-encryption-key'

function readPort(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return fallback
  }
  return parsed
}

function readJwtSecret(nodeEnv: string): string {
  const configuredSecret = process.env.JWT_SECRET?.trim()
  const secretIsPlaceholder =
    !configuredSecret || configuredSecret === exampleJwtSecret

  if (nodeEnv !== 'development' && secretIsPlaceholder) {
    throw new Error('JWT_SECRET must be set to a private value outside development.')
  }

  if (secretIsPlaceholder) {
    return developmentJwtSecret
  }

  return configuredSecret
}

function readConfigurationEncryptionKey(nodeEnv: string): string {
  const configuredKey = process.env.CONFIG_ENCRYPTION_KEY?.trim()
  const keyIsPlaceholder =
    !configuredKey || configuredKey === exampleEncryptionKey

  if (nodeEnv !== 'development' && keyIsPlaceholder) {
    throw new Error(
      'CONFIG_ENCRYPTION_KEY must be set to a private value outside development.',
    )
  }

  if (keyIsPlaceholder) {
    return developmentEncryptionKey
  }

  return configuredKey
}

function readMailTransport(nodeEnv: string): 'console' | 'smtp' {
  const configuredTransport = process.env.MAIL_TRANSPORT?.trim()
  if (configuredTransport === 'smtp' || configuredTransport === 'console') {
    return configuredTransport
  }

  if (nodeEnv === 'development' || nodeEnv === 'test') {
    return 'console'
  }

  throw new Error('MAIL_TRANSPORT must be smtp outside development.')
}

function readSmtpHost(mailTransport: 'console' | 'smtp'): string {
  const smtpHost = process.env.SMTP_HOST?.trim() ?? ''
  if (mailTransport === 'smtp' && smtpHost.length === 0) {
    throw new Error('SMTP_HOST must be set when MAIL_TRANSPORT is smtp.')
  }
  return smtpHost
}

function readSmtpUser(mailTransport: 'console' | 'smtp'): string {
  const smtpUser = process.env.SMTP_USER?.trim() ?? ''
  if (mailTransport === 'smtp' && smtpUser.length === 0) {
    throw new Error('SMTP_USER must be set when MAIL_TRANSPORT is smtp.')
  }
  return smtpUser
}

function readSmtpPass(mailTransport: 'console' | 'smtp'): string {
  const smtpPass = (process.env.SMTP_PASS ?? '').replace(/\s+/g, '')
  if (mailTransport === 'smtp' && smtpPass.length === 0) {
    throw new Error('SMTP_PASS must be set when MAIL_TRANSPORT is smtp.')
  }
  return smtpPass
}

const nodeEnv = process.env.NODE_ENV ?? 'development'
const mailTransport = readMailTransport(nodeEnv)

export const env = {
  port: readPort(process.env.PORT, 5000),
  mongoUri:
    process.env.MONGODB_URI ??
    'mongodb://127.0.0.1:27017/centralized-management-system',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  nodeEnv,
  jwtSecret: readJwtSecret(nodeEnv),
  configurationEncryptionKey: readConfigurationEncryptionKey(nodeEnv),
  sessionCookieName: 'cms_session',
  sessionMaxAgeMs: 8 * 60 * 60 * 1000,
  mailTransport,
  mailFrom: process.env.MAIL_FROM?.trim() || 'cms@localhost',
  smtpHost: readSmtpHost(mailTransport),
  smtpPort: readPort(process.env.SMTP_PORT, 587),
  smtpUser: readSmtpUser(mailTransport),
  smtpPass: readSmtpPass(mailTransport),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  passwordResetTokenTtlMs: readPort(
    process.env.PASSWORD_RESET_TOKEN_TTL_MS,
    60 * 60 * 1000,
  ),
}
