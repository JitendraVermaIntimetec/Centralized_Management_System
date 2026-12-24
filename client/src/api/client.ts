import axios from 'axios'

export const apiClient = axios.create({
  withCredentials: true,
})

export function readApiError(error: unknown, fallback: string): string {
  if (!axios.isAxiosError(error)) {
    return fallback
  }

  const message = error.response?.data?.error?.message
  if (typeof message === 'string' && message.length > 0) {
    return message
  }

  return fallback
}
