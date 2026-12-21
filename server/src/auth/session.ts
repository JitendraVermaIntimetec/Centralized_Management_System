import jwt from 'jsonwebtoken'
import type { CookieOptions, Response } from 'express'
import { env } from '../config/env.js'
import { isPlatformRole, type PlatformRole } from '../models/user.js'

export type SessionClaims = {
  userId: string
  role: PlatformRole
}

function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
    maxAge: env.sessionMaxAgeMs,
  }
}

export function createSessionToken(claims: SessionClaims): string {
  return jwt.sign(claims, env.jwtSecret, {
    expiresIn: Math.floor(env.sessionMaxAgeMs / 1000),
  })
}

export function readSessionClaims(token: string): SessionClaims | null {
  try {
    const payload = jwt.verify(token, env.jwtSecret)
    if (typeof payload !== 'object' || payload === null) {
      return null
    }

    const userId = 'userId' in payload ? payload.userId : undefined
    const role = 'role' in payload ? payload.role : undefined
    if (typeof userId !== 'string' || !isPlatformRole(role)) {
      return null
    }

    return { userId, role }
  } catch {
    return null
  }
}

export function setSessionCookie(response: Response, token: string): void {
  response.cookie(env.sessionCookieName, token, sessionCookieOptions())
}

export function clearSessionCookie(response: Response): void {
  response.clearCookie(env.sessionCookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
  })
}
