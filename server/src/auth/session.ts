import jwt from 'jsonwebtoken'
import type { CookieOptions, Response } from 'express'
import { env } from '../config/env.js'
import { isPlatformRole, type PlatformRole } from '../models/user.js'

export type SessionClaims = {
  userId: string
  role: PlatformRole
  sessionVersion: number
}

export class SessionManager {
  createToken(claims: SessionClaims): string {
    return jwt.sign(claims, env.jwtSecret, {
      expiresIn: Math.floor(env.sessionMaxAgeMs / 1000),
    })
  }

  readClaims(token: string): SessionClaims | null {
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

      const sessionVersion =
        'sessionVersion' in payload ? payload.sessionVersion : 0
      if (typeof sessionVersion !== 'number') {
        return null
      }

      return { userId, role, sessionVersion }
    } catch {
      return null
    }
  }

  setCookie(response: Response, token: string): void {
    response.cookie(env.sessionCookieName, token, this.cookieOptions())
  }

  clearCookie(response: Response): void {
    response.clearCookie(env.sessionCookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.nodeEnv === 'production',
      path: '/',
    })
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.nodeEnv === 'production',
      path: '/',
      maxAge: env.sessionMaxAgeMs,
    }
  }
}

export const sessionManager = new SessionManager()

export function createSessionToken(claims: SessionClaims): string {
  return sessionManager.createToken(claims)
}

export function readSessionClaims(token: string): SessionClaims | null {
  return sessionManager.readClaims(token)
}

export function setSessionCookie(response: Response, token: string): void {
  sessionManager.setCookie(response, token)
}

export function clearSessionCookie(response: Response): void {
  sessionManager.clearCookie(response)
}
