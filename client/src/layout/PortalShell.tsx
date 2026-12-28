import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

const leadingNavigation = [
  { to: '/', label: 'Overview', end: true, superAdminOnly: false },
  { to: '/applications', label: 'Applications', end: false, superAdminOnly: true },
  { to: '/users', label: 'Users', end: false, superAdminOnly: true },
]

export function PortalShell() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const isConfigurationsSection = location.pathname.startsWith('/configurations')
  const isAuditSection = location.pathname.startsWith('/audit')
  const [isHistoryMenuOpen, setIsHistoryMenuOpen] = useState(
    isConfigurationsSection,
  )
  const [isAuditMenuOpen, setIsAuditMenuOpen] = useState(isAuditSection)
  const visibleLeadingNavigation = leadingNavigation.filter(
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
          {visibleLeadingNavigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              {item.label}
            </NavLink>
          ))}

          <div className="nav-group">
            <button
              type="button"
              className={
                isConfigurationsSection
                  ? 'nav-link nav-dropdown active'
                  : 'nav-link nav-dropdown'
              }
              aria-expanded={isHistoryMenuOpen}
              onClick={() => setIsHistoryMenuOpen((current) => !current)}
            >
              <span>Configurations</span>
              <span
                className={
                  isHistoryMenuOpen
                    ? 'nav-dropdown-arrow open'
                    : 'nav-dropdown-arrow'
                }
                aria-hidden="true"
              />
            </button>
            {isHistoryMenuOpen ? (
              <div className="nav-submenu">
                <NavLink
                  to="/configurations"
                  end
                  className={({ isActive }) =>
                    isActive ? 'nav-link active' : 'nav-link'
                  }
                >
                  Keys
                </NavLink>
                <NavLink
                  to="/configurations/history"
                  className={({ isActive }) =>
                    isActive || location.pathname.endsWith('/history')
                      ? 'nav-link active'
                      : 'nav-link'
                  }
                >
                  History
                </NavLink>
              </div>
            ) : null}
          </div>

          <div className="nav-group">
            <button
              type="button"
              className={
                isAuditSection
                  ? 'nav-link nav-dropdown active'
                  : 'nav-link nav-dropdown'
              }
              aria-expanded={isAuditMenuOpen}
              onClick={() => setIsAuditMenuOpen((current) => !current)}
            >
              <span>Audit logs</span>
              <span
                className={
                  isAuditMenuOpen
                    ? 'nav-dropdown-arrow open'
                    : 'nav-dropdown-arrow'
                }
                aria-hidden="true"
              />
            </button>
            {isAuditMenuOpen ? (
              <div className="nav-submenu">
                <NavLink
                  to="/audit"
                  end
                  className={({ isActive }) =>
                    isActive ||
                    (location.pathname.startsWith('/audit/') &&
                      !location.pathname.startsWith('/audit/rejections'))
                      ? 'nav-link active'
                      : 'nav-link'
                  }
                >
                  Events
                </NavLink>
                {user?.role === 'super_admin' ? (
                  <NavLink
                    to="/audit/rejections"
                    className={({ isActive }) =>
                      isActive ? 'nav-link active' : 'nav-link'
                    }
                  >
                    Rejected events
                  </NavLink>
                ) : null}
              </div>
            ) : null}
          </div>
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
