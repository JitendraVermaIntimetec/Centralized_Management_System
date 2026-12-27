import bcrypt from 'bcryptjs'

const passwordSaltRounds = 12

export class PasswordHasher {
  hash(password: string): Promise<string> {
    return bcrypt.hash(password, passwordSaltRounds)
  }

  matches(password: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(password, passwordHash)
  }
}

export const passwordHasher = new PasswordHasher()

export function hashPassword(password: string): Promise<string> {
  return passwordHasher.hash(password)
}

export function passwordMatches(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return passwordHasher.matches(password, passwordHash)
}
