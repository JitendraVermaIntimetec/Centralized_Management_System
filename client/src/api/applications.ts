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

export class ApplicationsApi {
  async fetchApplications(): Promise<RegisteredApplication[]> {
    const response = await apiClient.get<{ applications: RegisteredApplication[] }>(
      '/api/v1/applications',
    )
    return response.data.applications
  }

  async fetchApplication(
    applicationId: string,
  ): Promise<RegisteredApplication> {
    const response = await apiClient.get<{ application: RegisteredApplication }>(
      `/api/v1/applications/${applicationId}`,
    )
    return response.data.application
  }

  async registerApplication(input: {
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

  async updateApplication(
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

  async fetchEnvironments(
    applicationId: string,
  ): Promise<ApplicationEnvironment[]> {
    const response = await apiClient.get<{ environments: ApplicationEnvironment[] }>(
      `/api/v1/applications/${applicationId}/environments`,
    )
    return response.data.environments
  }

  async createEnvironment(
    applicationId: string,
    name: string,
  ): Promise<ApplicationEnvironment> {
    const response = await apiClient.post<{ environment: ApplicationEnvironment }>(
      `/api/v1/applications/${applicationId}/environments`,
      { name },
    )
    return response.data.environment
  }

  async fetchCredentials(
    applicationId: string,
  ): Promise<ApplicationCredential[]> {
    const response = await apiClient.get<{ credentials: ApplicationCredential[] }>(
      `/api/v1/applications/${applicationId}/credentials`,
    )
    return response.data.credentials
  }

  async issueCredential(
    applicationId: string,
    input: { environmentIds: string[]; expiresAt?: string },
  ): Promise<IssuedCredential> {
    const response = await apiClient.post<IssuedCredential>(
      `/api/v1/applications/${applicationId}/credentials`,
      input,
    )
    return response.data
  }

  async rotateCredential(
    applicationId: string,
    credentialId: string,
  ): Promise<IssuedCredential> {
    const response = await apiClient.post<IssuedCredential>(
      `/api/v1/applications/${applicationId}/credentials/${credentialId}/rotate`,
    )
    return response.data
  }

  async revokeCredential(
    applicationId: string,
    credentialId: string,
  ): Promise<ApplicationCredential> {
    const response = await apiClient.post<{ credential: ApplicationCredential }>(
      `/api/v1/applications/${applicationId}/credentials/${credentialId}/revoke`,
    )
    return response.data.credential
  }

  async mapUserToApplication(input: {
    applicationId: string
    email: string
    role: ApplicationRole
  }): Promise<void> {
    await apiClient.post(`/api/v1/applications/${input.applicationId}/members`, {
      email: input.email,
      role: input.role,
    })
  }
}

export const applicationsApi = new ApplicationsApi()

export function fetchApplications(): Promise<RegisteredApplication[]> {
  return applicationsApi.fetchApplications()
}

export function fetchApplication(
  applicationId: string,
): Promise<RegisteredApplication> {
  return applicationsApi.fetchApplication(applicationId)
}

export function registerApplication(input: {
  appCode: string
  name: string
  description: string
}): Promise<RegisteredApplication> {
  return applicationsApi.registerApplication(input)
}

export function updateApplication(
  applicationId: string,
  input: {
    name?: string
    description?: string
    status?: 'active' | 'inactive'
  },
): Promise<RegisteredApplication> {
  return applicationsApi.updateApplication(applicationId, input)
}

export function fetchEnvironments(
  applicationId: string,
): Promise<ApplicationEnvironment[]> {
  return applicationsApi.fetchEnvironments(applicationId)
}

export function createEnvironment(
  applicationId: string,
  name: string,
): Promise<ApplicationEnvironment> {
  return applicationsApi.createEnvironment(applicationId, name)
}

export function fetchCredentials(
  applicationId: string,
): Promise<ApplicationCredential[]> {
  return applicationsApi.fetchCredentials(applicationId)
}

export function issueCredential(
  applicationId: string,
  input: { environmentIds: string[]; expiresAt?: string },
): Promise<IssuedCredential> {
  return applicationsApi.issueCredential(applicationId, input)
}

export function rotateCredential(
  applicationId: string,
  credentialId: string,
): Promise<IssuedCredential> {
  return applicationsApi.rotateCredential(applicationId, credentialId)
}

export function revokeCredential(
  applicationId: string,
  credentialId: string,
): Promise<ApplicationCredential> {
  return applicationsApi.revokeCredential(applicationId, credentialId)
}

export function mapUserToApplication(input: {
  applicationId: string
  email: string
  role: ApplicationRole
}): Promise<void> {
  return applicationsApi.mapUserToApplication(input)
}
