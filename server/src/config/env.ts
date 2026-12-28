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

const nodeEnv = process.env.NODE_ENV ?? 'development'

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
}
