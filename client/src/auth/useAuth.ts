import { createContext, useContext } from 'react'
import type { SessionUser } from '../api/auth'

export type AuthContextValue = {
  user: SessionUser | null
  isLoading: boolean
  login: (input: { email: string; password: string }) => Promise<void>
  signup: (input: { name: string; email: string; password: string }) => Promise<void>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.')
  }
  return context
}
