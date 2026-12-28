import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { NavDropdown } from './NavDropdown'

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

          <NavDropdown
            label="Configurations"
            isSectionActive={isConfigurationsSection}
            isOpen={isHistoryMenuOpen}
            onToggle={() => setIsHistoryMenuOpen((current) => !current)}
            links={[
              { to: '/configurations', label: 'Keys', end: true },
              {
                to: '/configurations/history',
                label: 'History',
                isActive: (isActive) =>
                  isActive || location.pathname.endsWith('/history'),
              },
            ]}
          />

          <NavDropdown
            label="Audit logs"
            isSectionActive={isAuditSection}
            isOpen={isAuditMenuOpen}
            onToggle={() => setIsAuditMenuOpen((current) => !current)}
            links={[
              {
                to: '/audit',
                label: 'Events',
                end: true,
                isActive: (isActive) =>
                  isActive || isAuditEventDetailPath(location.pathname),
              },
              ...(user?.role === 'super_admin'
                ? [{ to: '/audit/rejections', label: 'Rejected events' }]
                : []),
            ]}
          />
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

function isAuditEventDetailPath(pathname: string): boolean {
  return (
    pathname.startsWith('/audit/') && !pathname.startsWith('/audit/rejections')
  )
}
