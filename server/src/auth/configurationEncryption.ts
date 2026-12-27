import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { env } from '../config/env.js'

const ciphertextPrefix = 'enc:v1:'
const ivByteLength = 12

export class ConfigurationEncryptor {
  encrypt(plainText: string): string {
    const iv = randomBytes(ivByteLength)
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey(), iv)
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

  decrypt(storedValue: unknown): unknown {
    if (typeof storedValue !== 'string' || !storedValue.startsWith(ciphertextPrefix)) {
      return storedValue
    }

    const [, , ivText, authTagText, encryptedText] = storedValue.split(':')
    if (!ivText || !authTagText || !encryptedText) {
      throw new Error('Stored configuration secret is invalid.')
    }

    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey(),
      Buffer.from(ivText, 'base64url'),
    )
    decipher.setAuthTag(Buffer.from(authTagText, 'base64url'))

    return Buffer.concat([
      decipher.update(Buffer.from(encryptedText, 'base64url')),
      decipher.final(),
    ]).toString('utf8')
  }

  store(dataType: string, value: unknown): unknown {
    if (dataType === 'secret' && typeof value === 'string') {
      return this.encrypt(value)
    }

    return value
  }

  reveal(dataType: string, storedValue: unknown): unknown {
    if (dataType === 'secret') {
      return this.decrypt(storedValue)
    }

    return storedValue
  }

  private encryptionKey(): Buffer {
    return createHash('sha256').update(env.configurationEncryptionKey).digest()
  }
}

export const configurationEncryptor = new ConfigurationEncryptor()

export function encryptConfigurationSecret(plainText: string): string {
  return configurationEncryptor.encrypt(plainText)
}

export function decryptConfigurationSecret(storedValue: unknown): unknown {
  return configurationEncryptor.decrypt(storedValue)
}

export function storeConfigurationValue(
  dataType: string,
  value: unknown,
): unknown {
  return configurationEncryptor.store(dataType, value)
}

export function revealConfigurationValue(
  dataType: string,
  storedValue: unknown,
): unknown {
  return configurationEncryptor.reveal(dataType, storedValue)
}
