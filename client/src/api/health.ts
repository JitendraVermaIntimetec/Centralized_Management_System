import axios from 'axios'

export type ServiceHealth = {
  status: string
  service: string
  database: 'connected' | 'disconnected'
}

export async function fetchServiceHealth(): Promise<ServiceHealth> {
  const response = await axios.get<ServiceHealth>('/api/v1/health')
  return response.data
}
