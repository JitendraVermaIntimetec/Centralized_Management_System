import type { ApplicationRole } from './auth'
import { apiClient } from './client'

export type RegisteredApplication = {
  id: string
  appCode: string
  name: string
  description: string
  status: 'active' | 'inactive'
  createdAt: string
}

export async function fetchApplications(): Promise<RegisteredApplication[]> {
  const response = await apiClient.get<{ applications: RegisteredApplication[] }>(
    '/api/v1/applications',
  )
  return response.data.applications
}

export async function registerApplication(input: {
  appCode: string
  name: string
  description: string
}): Promise<RegisteredApplication> {
  const response = await apiClient.post<{ application: RegisteredApplication }>(
    '/api/v1/applications',
    input,
  )
  return response.data.application
}

export async function mapUserToApplication(input: {
  applicationId: string
  email: string
  role: ApplicationRole
}): Promise<void> {
  await apiClient.post(`/api/v1/applications/${input.applicationId}/members`, {
    email: input.email,
    role: input.role,
  })
}
