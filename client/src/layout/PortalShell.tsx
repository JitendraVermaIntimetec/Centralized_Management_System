import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

const navigation = [
  { to: '/', label: 'Overview', end: true, superAdminOnly: false },
  { to: '/applications', label: 'Applications', end: false, superAdminOnly: true },
  { to: '/users', label: 'Users', end: false, superAdminOnly: true },
  { to: '/configurations', label: 'Configurations', end: false, superAdminOnly: false },
  { to: '/audit', label: 'Audit logs', end: false, superAdminOnly: false },
]

export function PortalShell() {
  const { user, logout } = useAuth()
  const visibleNavigation = navigation.filter(
    (item) => !item.superAdminOnly || user?.role === 'super_admin',
  )

  async function handleSignOut() {
    await logout()
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <p className="brand">CMS</p>
        <nav aria-label="Primary">
          {visibleNavigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="session-panel">
          <p className="session-name">{user?.name}</p>
          <p className="session-email">{user?.email}</p>
          <button type="button" className="sign-out" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </aside>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
