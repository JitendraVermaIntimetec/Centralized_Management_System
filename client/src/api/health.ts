import { apiClient } from './client'

export type ServiceHealth = {
  status: string
  service: string
  database: 'connected' | 'disconnected'
}

export class HealthApi {
  async fetchServiceHealth(): Promise<ServiceHealth> {
    const response = await apiClient.get<ServiceHealth>('/api/v1/health')
    return response.data
  }
}

export const healthApi = new HealthApi()

export function fetchServiceHealth(): Promise<ServiceHealth> {
  return healthApi.fetchServiceHealth()
}
