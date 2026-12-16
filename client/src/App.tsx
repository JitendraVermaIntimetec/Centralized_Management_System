import { NavLink, Route, Routes } from 'react-router-dom'
import { DashboardPage } from './pages/DashboardPage'
import { ModulePage } from './pages/ModulePage'

const navigation = [
  { to: '/', label: 'Overview', end: true },
  { to: '/applications', label: 'Applications', end: false },
  { to: '/configurations', label: 'Configurations', end: false },
  { to: '/audit', label: 'Audit logs', end: false },
]

export default function App() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <p className="brand">CMS</p>
        <nav aria-label="Primary">
          {navigation.map((item) => (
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
      </aside>
      <main>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route
            path="/applications"
            element={
              <ModulePage
                phase="Phase 2"
                title="Application registry"
                summary="Register applications, define environments, and issue API credentials for each integration."
              />
            }
          />
          <Route
            path="/configurations"
            element={
              <ModulePage
                phase="Phase 3"
                title="Configuration management"
                summary="Manage grouped keys by application and environment, then publish immutable versions."
              />
            }
          />
          <Route
            path="/audit"
            element={
              <ModulePage
                phase="Phase 6"
                title="Audit investigation"
                summary="Search ingested events by application, actor, action, entity, and date."
              />
            }
          />
        </Routes>
      </main>
    </div>
  )
}
