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

export async function fetchSignupStatus(): Promise<boolean> {
  const response = await apiClient.get<{ signupOpen: boolean }>(
    '/api/v1/auth/signup-status',
  )
  return response.data.signupOpen
}

export async function fetchCurrentUser(): Promise<SessionUser | null> {
  try {
    const response = await apiClient.get<AuthResponse>('/api/v1/auth/me')
    return response.data.user
  } catch {
    return null
  }
}

export async function signup(input: {
  name: string
  email: string
  password: string
}): Promise<SessionUser> {
  const response = await apiClient.post<AuthResponse>('/api/v1/auth/signup', input)
  return response.data.user
}

export async function login(input: {
  email: string
  password: string
}): Promise<SessionUser> {
  const response = await apiClient.post<AuthResponse>('/api/v1/auth/login', input)
  return response.data.user
}

export async function logout(): Promise<void> {
  await apiClient.post('/api/v1/auth/logout')
}
