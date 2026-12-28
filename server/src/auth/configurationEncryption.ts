import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { env } from '../config/env.js'

const ciphertextPrefix = 'enc:v1:'
const ivByteLength = 12

export function encryptConfigurationSecret(plainText: string): string {
  const iv = randomBytes(ivByteLength)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const encrypted = Buffer.concat([
    cipher.update(plainText, 'utf8'),
    cipher.final(),
  ])
  const authTag = cipher.getAuthTag()

  return [
    ciphertextPrefix.slice(0, -1),
    iv.toString('base64url'),
    authTag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':')
}

export function decryptConfigurationSecret(storedValue: unknown): unknown {
  if (typeof storedValue !== 'string' || !storedValue.startsWith(ciphertextPrefix)) {
    return storedValue
  }

  const [, , ivText, authTagText, encryptedText] = storedValue.split(':')
  if (!ivText || !authTagText || !encryptedText) {
    throw new Error('Stored configuration secret is invalid.')
  }

  const decipher = createDecipheriv(
    'aes-256-gcm',
    encryptionKey(),
    Buffer.from(ivText, 'base64url'),
  )
  decipher.setAuthTag(Buffer.from(authTagText, 'base64url'))

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, 'base64url')),
    decipher.final(),
  ]).toString('utf8')
}

export function storeConfigurationValue(
  dataType: string,
  value: unknown,
): unknown {
  if (dataType === 'secret' && typeof value === 'string') {
    return encryptConfigurationSecret(value)
  }

  return value
}

export function revealConfigurationValue(
  dataType: string,
  storedValue: unknown,
): unknown {
  if (dataType === 'secret') {
    return decryptConfigurationSecret(storedValue)
  }

  return storedValue
}

function encryptionKey(): Buffer {
  return createHash('sha256').update(env.configurationEncryptionKey).digest()
}
