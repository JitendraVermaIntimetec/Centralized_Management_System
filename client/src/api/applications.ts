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

export type ApplicationEnvironment = {
  id: string
  applicationId: string
  name: string
  status: 'active' | 'inactive'
  createdAt: string
}

export type ApplicationCredential = {
  id: string
  applicationId: string
  environmentIds: string[]
  environmentNames: string[]
  scopes: string[]
  expiresAt: string | null
  revokedAt: string | null
  createdAt: string
}

export type IssuedCredential = {
  credential: ApplicationCredential
  secret: string
}

export async function fetchApplications(): Promise<RegisteredApplication[]> {
  const response = await apiClient.get<{ applications: RegisteredApplication[] }>(
    '/api/v1/applications',
  )
  return response.data.applications
}

export async function fetchApplication(
  applicationId: string,
): Promise<RegisteredApplication> {
  const response = await apiClient.get<{ application: RegisteredApplication }>(
    `/api/v1/applications/${applicationId}`,
  )
  return response.data.application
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

export async function updateApplication(
  applicationId: string,
  input: {
    name?: string
    description?: string
    status?: 'active' | 'inactive'
  },
): Promise<RegisteredApplication> {
  const response = await apiClient.patch<{ application: RegisteredApplication }>(
    `/api/v1/applications/${applicationId}`,
    input,
  )
  return response.data.application
}

export async function fetchEnvironments(
  applicationId: string,
): Promise<ApplicationEnvironment[]> {
  const response = await apiClient.get<{ environments: ApplicationEnvironment[] }>(
    `/api/v1/applications/${applicationId}/environments`,
  )
  return response.data.environments
}

export async function createEnvironment(
  applicationId: string,
  name: string,
): Promise<ApplicationEnvironment> {
  const response = await apiClient.post<{ environment: ApplicationEnvironment }>(
    `/api/v1/applications/${applicationId}/environments`,
    { name },
  )
  return response.data.environment
}

export async function fetchCredentials(
  applicationId: string,
): Promise<ApplicationCredential[]> {
  const response = await apiClient.get<{ credentials: ApplicationCredential[] }>(
    `/api/v1/applications/${applicationId}/credentials`,
  )
  return response.data.credentials
}

export async function issueCredential(
  applicationId: string,
  input: { environmentIds: string[]; expiresAt?: string },
): Promise<IssuedCredential> {
  const response = await apiClient.post<IssuedCredential>(
    `/api/v1/applications/${applicationId}/credentials`,
    input,
  )
  return response.data
}

export async function rotateCredential(
  applicationId: string,
  credentialId: string,
): Promise<IssuedCredential> {
  const response = await apiClient.post<IssuedCredential>(
    `/api/v1/applications/${applicationId}/credentials/${credentialId}/rotate`,
  )
  return response.data
}

export async function revokeCredential(
  applicationId: string,
  credentialId: string,
): Promise<ApplicationCredential> {
  const response = await apiClient.post<{ credential: ApplicationCredential }>(
    `/api/v1/applications/${applicationId}/credentials/${credentialId}/revoke`,
  )
  return response.data.credential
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
