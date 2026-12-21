import type { ApplicationRole, PlatformRole } from './auth'
import { apiClient } from './client'

export type UserMembership = {
  applicationId: string
  appCode: string
  applicationName: string
  role: ApplicationRole
}

export type ManagedUser = {
  id: string
  name: string
  email: string
  role: PlatformRole
  status: 'active' | 'inactive'
  memberships: UserMembership[]
}

export async function fetchUsers(): Promise<ManagedUser[]> {
  const response = await apiClient.get<{ users: ManagedUser[] }>('/api/v1/users')
  return response.data.users
}

export async function createUser(input: {
  name: string
  email: string
  password: string
  role: ApplicationRole
  applicationId: string
}): Promise<ManagedUser> {
  const response = await apiClient.post<{ user: ManagedUser }>(
    '/api/v1/users',
    input,
  )
  return response.data.user
}
