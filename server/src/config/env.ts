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

function readPositiveInteger(value: string | undefined, fallback: number): number {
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

type MailTransportName = 'console' | 'smtp'

export function readMailTransport(
  value: string | undefined,
  nodeEnv: string,
): MailTransportName {
  const configuredTransport = value?.trim() ?? ''
  if (configuredTransport === 'smtp') {
    return 'smtp'
  }
  if (configuredTransport !== '' && configuredTransport !== 'console') {
    throw new Error('MAIL_TRANSPORT must be console or smtp.')
  }

  if (nodeEnv === 'development' || nodeEnv === 'test') {
    return 'console'
  }

  throw new Error('MAIL_TRANSPORT must be smtp outside development.')
}

function requireForSmtp(
  name: string,
  value: string,
  mailTransport: MailTransportName,
): string {
  if (mailTransport === 'smtp' && value.length === 0) {
    throw new Error(`${name} must be set when MAIL_TRANSPORT is smtp.`)
  }
  return value
}

const nodeEnv = process.env.NODE_ENV ?? 'development'
const mailTransport = readMailTransport(process.env.MAIL_TRANSPORT, nodeEnv)

export const env = {
  port: readPositiveInteger(process.env.PORT, 5000),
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
  smtpHost: requireForSmtp(
    'SMTP_HOST',
    process.env.SMTP_HOST?.trim() ?? '',
    mailTransport,
  ),
  smtpPort: readPositiveInteger(process.env.SMTP_PORT, 587),
  smtpUser: requireForSmtp(
    'SMTP_USER',
    process.env.SMTP_USER?.trim() ?? '',
    mailTransport,
  ),
  smtpPass: requireForSmtp(
    'SMTP_PASS',
    (process.env.SMTP_PASS ?? '').replace(/\s+/g, ''),
    mailTransport,
  ),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  passwordResetTokenTtlMs: readPositiveInteger(
    process.env.PASSWORD_RESET_TOKEN_TTL_MS,
    60 * 60 * 1000,
  ),
  passwordResetCooldownMs: readPositiveInteger(
    process.env.PASSWORD_RESET_COOLDOWN_MS,
    60 * 1000,
  ),
  trustProxyHops: readPositiveInteger(process.env.TRUST_PROXY_HOPS, 0),
}
