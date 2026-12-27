import { apiClient } from './client'

export type ShareTarget = {
  id: string
  appCode: string
  name: string
}

export type ShareGrant = {
  id: string
  sourceApplicationId: string
  targetApplicationId: string
  targetAppCode: string
  targetApplicationName: string
  environmentId: string
  environmentName: string
  groupId: string | null
  groupName: string | null
  configurationIds: string[]
  status: 'active' | 'inactive'
  createdAt: string
}

export class ShareGrantsApi {
  async fetchShareTargets(applicationId: string): Promise<ShareTarget[]> {
    const response = await apiClient.get<{ targets: ShareTarget[] }>(
      `/api/v1/applications/${applicationId}/share-grants/targets`,
    )
    return response.data.targets
  }

  async fetchShareGrants(
    applicationId: string,
  ): Promise<{ grants: ShareGrant[]; canWrite: boolean }> {
    const response = await apiClient.get<{
      grants: ShareGrant[]
      canWrite: boolean
    }>(`/api/v1/applications/${applicationId}/share-grants`)
    return response.data
  }

  async createShareGrant(
    applicationId: string,
    input: {
      targetApplicationId: string
      environmentId: string
      groupId?: string
      configurationIds?: string[]
    },
  ): Promise<ShareGrant> {
    const response = await apiClient.post<{ grant: ShareGrant }>(
      `/api/v1/applications/${applicationId}/share-grants`,
      input,
    )
    return response.data.grant
  }

  async updateShareGrantStatus(
    applicationId: string,
    grantId: string,
    status: 'active' | 'inactive',
  ): Promise<ShareGrant> {
    const response = await apiClient.patch<{ grant: ShareGrant }>(
      `/api/v1/applications/${applicationId}/share-grants/${grantId}`,
      { status },
    )
    return response.data.grant
  }
}

export const shareGrantsApi = new ShareGrantsApi()

export function fetchShareTargets(
  applicationId: string,
): Promise<ShareTarget[]> {
  return shareGrantsApi.fetchShareTargets(applicationId)
}

export function fetchShareGrants(
  applicationId: string,
): Promise<{ grants: ShareGrant[]; canWrite: boolean }> {
  return shareGrantsApi.fetchShareGrants(applicationId)
}

export function createShareGrant(
  applicationId: string,
  input: {
    targetApplicationId: string
    environmentId: string
    groupId?: string
    configurationIds?: string[]
  },
): Promise<ShareGrant> {
  return shareGrantsApi.createShareGrant(applicationId, input)
}

export function updateShareGrantStatus(
  applicationId: string,
  grantId: string,
  status: 'active' | 'inactive',
): Promise<ShareGrant> {
  return shareGrantsApi.updateShareGrantStatus(applicationId, grantId, status)
}
