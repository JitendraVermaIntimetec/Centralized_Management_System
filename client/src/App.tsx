import { Route, Routes } from 'react-router-dom'
import { RequireAuth } from './auth/RequireAuth'
import { PortalShell } from './layout/PortalShell'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { ModulePage } from './pages/ModulePage'
import { SignupPage } from './pages/SignupPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<PortalShell />}>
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
        </Route>
      </Route>
    </Routes>
  )
}
