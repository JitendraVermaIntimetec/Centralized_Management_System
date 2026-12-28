import { apiClient } from './client'

export type ApplicationRole = 'application_admin' | 'developer' | 'auditor'

export type PlatformRole = 'super_admin' | ApplicationRole

export type SessionUser = {
  id: string
  name: string
  email: string
  role: PlatformRole
  status: 'active' | 'inactive'
}

type AuthResponse = {
  user: SessionUser
}

export class AuthApi {
  async fetchSignupStatus(): Promise<boolean> {
    const response = await apiClient.get<{ signupOpen: boolean }>(
      '/api/v1/auth/signup-status',
    )
    return response.data.signupOpen
  }

  async fetchCurrentUser(): Promise<SessionUser | null> {
    try {
      const response = await apiClient.get<AuthResponse>('/api/v1/auth/me')
      return response.data.user
    } catch {
      return null
    }
  }

  async signup(input: {
    name: string
    email: string
    password: string
  }): Promise<SessionUser> {
    const response = await apiClient.post<AuthResponse>('/api/v1/auth/signup', input)
    return response.data.user
  }

  async login(input: {
    email: string
    password: string
  }): Promise<SessionUser> {
    const response = await apiClient.post<AuthResponse>('/api/v1/auth/login', input)
    return response.data.user
  }

  async logout(): Promise<void> {
    await apiClient.post('/api/v1/auth/logout')
  }

  async requestPasswordReset(email: string): Promise<string> {
    const response = await apiClient.post<{ message: string }>(
      '/api/v1/auth/forgot-password',
      { email },
    )
    return response.data.message
  }

  async resetPassword(input: {
    token: string
    password: string
  }): Promise<string> {
    const response = await apiClient.post<{ message: string }>(
      '/api/v1/auth/reset-password',
      input,
    )
    return response.data.message
  }
}

export const authApi = new AuthApi()

export function fetchSignupStatus(): Promise<boolean> {
  return authApi.fetchSignupStatus()
}

export function fetchCurrentUser(): Promise<SessionUser | null> {
  return authApi.fetchCurrentUser()
}

export function signup(input: {
  name: string
  email: string
  password: string
}): Promise<SessionUser> {
  return authApi.signup(input)
}

export function login(input: {
  email: string
  password: string
}): Promise<SessionUser> {
  return authApi.login(input)
}

export function logout(): Promise<void> {
  return authApi.logout()
}

export function requestPasswordReset(email: string): Promise<string> {
  return authApi.requestPasswordReset(email)
}

export function resetPassword(input: {
  token: string
  password: string
}): Promise<string> {
  return authApi.resetPassword(input)
}
