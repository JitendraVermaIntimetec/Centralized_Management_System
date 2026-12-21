import type { ReactNode } from 'react'
import { useAuth } from './useAuth'

type RequireSuperAdminProps = {
  children: ReactNode
}

export function RequireSuperAdmin({ children }: RequireSuperAdminProps) {
  const { user } = useAuth()

  if (user?.role !== 'super_admin') {
    return (
      <section className="page">
        <header className="page-header">
          <p className="eyebrow">Restricted</p>
          <h1>Super Admin access required</h1>
          <p className="lede">
            Only a Super Admin can register applications or create and map users.
          </p>
        </header>
      </section>
    )
  }

  return children
}
