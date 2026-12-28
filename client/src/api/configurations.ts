import { apiClient } from './client'

export const configurationDataTypes = [
  'string',
  'number',
  'boolean',
  'json',
  'secret',
] as const

export type ConfigurationDataType = (typeof configurationDataTypes)[number]
export type ConfigurationValue = string | number | boolean | unknown

export type ConfigurationGroup = {
  id: string
  applicationId: string
  name: string
  description: string
  status: 'active' | 'inactive'
  createdAt: string
}

export type ManagedConfiguration = {
  id: string
  applicationId: string
  environmentId: string
  groupId: string
  groupName: string
  key: string
  dataType: ConfigurationDataType
  isSecret: boolean
  description: string
  status: 'active' | 'inactive'
  value: ConfigurationValue | null
  version: number
  updatedAt: string
}

export type ConfigurationVersion = {
  id: string
  configurationId: string
  version: number
  value: ConfigurationValue | null
  changeReason: string
  createdBy: string
  createdByName: string
  createdAt: string
}

export type ConfigurationHistorySearchResult = {
  id: string
  applicationId: string
  applicationName: string
  environmentId: string
  environmentName: string
  groupId: string
  groupName: string
  key: string
  dataType: ConfigurationDataType
  isSecret: boolean
  status: 'active' | 'inactive'
  value: ConfigurationValue | null
  version: number
  createdAt: string
}

export class ConfigurationsApi {
  async fetchConfigurationGroups(
    applicationId: string,
  ): Promise<{ groups: ConfigurationGroup[]; canWrite: boolean }> {
    const response = await apiClient.get<{
      groups: ConfigurationGroup[]
      canWrite: boolean
    }>(`/api/v1/applications/${applicationId}/groups`)
    return response.data
  }

  async createConfigurationGroup(
    applicationId: string,
    input: { name: string; description: string },
  ): Promise<ConfigurationGroup> {
    const response = await apiClient.post<{ group: ConfigurationGroup }>(
      `/api/v1/applications/${applicationId}/groups`,
      input,
    )
    return response.data.group
  }

  async fetchConfigurations(
    applicationId: string,
    environmentId: string,
  ): Promise<{ configurations: ManagedConfiguration[]; canWrite: boolean }> {
    const response = await apiClient.get<{
      configurations: ManagedConfiguration[]
      canWrite: boolean
    }>(
      `/api/v1/applications/${applicationId}/environments/${environmentId}/configurations`,
    )
    return response.data
  }

  async createConfiguration(
    applicationId: string,
    environmentId: string,
    input: {
      groupId: string
      key: string
      dataType: ConfigurationDataType
      value: ConfigurationValue
      description: string
    },
  ): Promise<ManagedConfiguration> {
    const response = await apiClient.post<{ configuration: ManagedConfiguration }>(
      `/api/v1/applications/${applicationId}/environments/${environmentId}/configurations`,
      input,
    )
    return response.data.configuration
  }

  async fetchConfiguration(
    configurationId: string,
  ): Promise<{ configuration: ManagedConfiguration; canWrite: boolean }> {
    const response = await apiClient.get<{
      configuration: ManagedConfiguration
      canWrite: boolean
    }>(`/api/v1/configurations/${configurationId}`)
    return response.data
  }

  async updateConfiguration(
    configurationId: string,
    input: { value?: ConfigurationValue; description?: string },
  ): Promise<ManagedConfiguration> {
    const response = await apiClient.put<{ configuration: ManagedConfiguration }>(
      `/api/v1/configurations/${configurationId}`,
      input,
    )
    return response.data.configuration
  }

  async searchConfigurationHistory(query: {
    applicationId: string
    environmentId?: string
    groupId?: string
    q?: string
    from?: string
    to?: string
  }): Promise<{
    results: ConfigurationHistorySearchResult[]
    truncated: boolean
  }> {
    const response = await apiClient.get<{
      results: ConfigurationHistorySearchResult[]
      truncated: boolean
    }>('/api/v1/configurations/history', { params: query })
    return response.data
  }

  async fetchConfigurationVersions(
    configurationId: string,
  ): Promise<ConfigurationVersion[]> {
    const response = await apiClient.get<{ versions: ConfigurationVersion[] }>(
      `/api/v1/configurations/${configurationId}/versions`,
    )
    return response.data.versions
  }

  async rollbackConfiguration(
    configurationId: string,
    version: number,
  ): Promise<ManagedConfiguration> {
    const response = await apiClient.post<{ configuration: ManagedConfiguration }>(
      `/api/v1/configurations/${configurationId}/rollback`,
      { version },
    )
    return response.data.configuration
  }

  async updateConfigurationStatus(
    configurationId: string,
    status: 'active' | 'inactive',
  ): Promise<ManagedConfiguration> {
    const response = await apiClient.patch<{
      configuration: ManagedConfiguration
    }>(`/api/v1/configurations/${configurationId}`, { status })
    return response.data.configuration
  }
}

export const configurationsApi = new ConfigurationsApi()

export function fetchConfigurationGroups(
  applicationId: string,
): Promise<{ groups: ConfigurationGroup[]; canWrite: boolean }> {
  return configurationsApi.fetchConfigurationGroups(applicationId)
}

export function createConfigurationGroup(
  applicationId: string,
  input: { name: string; description: string },
): Promise<ConfigurationGroup> {
  return configurationsApi.createConfigurationGroup(applicationId, input)
}

export function fetchConfigurations(
  applicationId: string,
  environmentId: string,
): Promise<{ configurations: ManagedConfiguration[]; canWrite: boolean }> {
  return configurationsApi.fetchConfigurations(applicationId, environmentId)
}

export function createConfiguration(
  applicationId: string,
  environmentId: string,
  input: {
    groupId: string
    key: string
    dataType: ConfigurationDataType
    value: ConfigurationValue
    description: string
  },
): Promise<ManagedConfiguration> {
  return configurationsApi.createConfiguration(
    applicationId,
    environmentId,
    input,
  )
}

export function fetchConfiguration(
  configurationId: string,
): Promise<{ configuration: ManagedConfiguration; canWrite: boolean }> {
  return configurationsApi.fetchConfiguration(configurationId)
}

export function updateConfiguration(
  configurationId: string,
  input: { value?: ConfigurationValue; description?: string },
): Promise<ManagedConfiguration> {
  return configurationsApi.updateConfiguration(configurationId, input)
}

export function searchConfigurationHistory(query: {
  applicationId: string
  environmentId?: string
  groupId?: string
  q?: string
  from?: string
  to?: string
}): Promise<{
  results: ConfigurationHistorySearchResult[]
  truncated: boolean
}> {
  return configurationsApi.searchConfigurationHistory(query)
}

export function localHistoryDayBound(
  date: string,
  boundary: 'start' | 'end',
): string {
  const [year, month, day] = date.split('-').map(Number)
  const localDate =
    boundary === 'start'
      ? new Date(year, month - 1, day, 0, 0, 0, 0)
      : new Date(year, month - 1, day, 23, 59, 59, 999)
  return localDate.toISOString()
}

export function fetchConfigurationVersions(
  configurationId: string,
): Promise<ConfigurationVersion[]> {
  return configurationsApi.fetchConfigurationVersions(configurationId)
}

export function rollbackConfiguration(
  configurationId: string,
  version: number,
): Promise<ManagedConfiguration> {
  return configurationsApi.rollbackConfiguration(configurationId, version)
}

export function updateConfigurationStatus(
  configurationId: string,
  status: 'active' | 'inactive',
): Promise<ManagedConfiguration> {
  return configurationsApi.updateConfigurationStatus(configurationId, status)
}
