import { apiClient } from './client'

export type ServiceHealth = {
  status: string
  service: string
  database: 'connected' | 'disconnected'
}

export async function fetchServiceHealth(): Promise<ServiceHealth> {
  const response = await apiClient.get<ServiceHealth>('/api/v1/health')
  return response.data
}
