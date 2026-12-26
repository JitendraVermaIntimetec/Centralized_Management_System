import { Route, Routes } from 'react-router-dom'
import { RequireAuth } from './auth/RequireAuth'
import { PortalShell } from './layout/PortalShell'
import { ApplicationDetailPage } from './pages/ApplicationDetailPage'
import { ApplicationsPage } from './pages/ApplicationsPage'
import { ConfigurationHistoryPage } from './pages/ConfigurationHistoryPage'
import { ConfigurationHistorySearchPage } from './pages/ConfigurationHistorySearchPage'
import { ConfigurationsPage } from './pages/ConfigurationsPage'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { ModulePage } from './pages/ModulePage'
import { SignupPage } from './pages/SignupPage'
import { UsersPage } from './pages/UsersPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<PortalShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/applications" element={<ApplicationsPage />} />
          <Route
            path="/applications/:applicationId"
            element={<ApplicationDetailPage />}
          />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/configurations" element={<ConfigurationsPage />} />
          <Route
            path="/configurations/history"
            element={<ConfigurationHistorySearchPage />}
          />
          <Route
            path="/configurations/:configurationId/history"
            element={<ConfigurationHistoryPage />}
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
        </Route>
      </Route>
    </Routes>
  )
}
