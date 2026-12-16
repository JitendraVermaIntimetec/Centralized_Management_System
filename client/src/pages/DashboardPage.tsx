import { useEffect, useState } from 'react'
import { fetchServiceHealth } from '../api/health'
import type { ServiceHealth } from '../api/health'

type HealthState =
  | { kind: 'loading' }
  | { kind: 'ready'; health: ServiceHealth }
  | { kind: 'unavailable' }

const modules = [
  {
    title: 'Configuration sharing',
    detail:
      'Register applications, scope values by environment, and keep immutable versions with rollback.',
  },
  {
    title: 'Audit log management',
    detail:
      'Ingest activity events from integrated applications and search them by actor, action, and time.',
  },
]

const roles = [
  'Super Admin',
  'Application Admin',
  'Developer / Integration User',
  'Auditor / Viewer',
]

function healthLabel(state: HealthState): string {
  if (state.kind === 'loading') {
    return 'Checking the API'
  }
  if (state.kind === 'unavailable') {
    return 'API unreachable'
  }
  if (state.health.database === 'connected') {
    return 'API ready, database connected'
  }
  return 'API ready, database disconnected'
}

function statusClass(state: HealthState): string {
  if (state.kind === 'ready' && state.health.database === 'disconnected') {
    return 'status status-warn'
  }
  return `status status-${state.kind}`
}

export function DashboardPage() {
  const [healthState, setHealthState] = useState<HealthState>({ kind: 'loading' })

  useEffect(() => {
    let ignore = false

    fetchServiceHealth()
      .then((health) => {
        if (!ignore) {
          setHealthState({ kind: 'ready', health })
        }
      })
      .catch(() => {
        if (!ignore) {
          setHealthState({ kind: 'unavailable' })
        }
      })

    return () => {
      ignore = true
    }
  }, [])

  return (
    <section className="page">
      <header className="page-header">
        <p className="eyebrow">Centralized Management System</p>
        <h1>Configuration and audit platform</h1>
        <p className="lede">
          One administration portal for application configuration and activity
          history. Integrated applications call the platform through authenticated
          REST APIs.
        </p>
      </header>

      <p className={statusClass(healthState)}>
        {healthLabel(healthState)}
        {healthState.kind === 'ready' ? ` · ${healthState.health.service}` : ''}
      </p>

      <div className="card-grid">
        {modules.map((module) => (
          <article className="card" key={module.title}>
            <h2>{module.title}</h2>
            <p>{module.detail}</p>
          </article>
        ))}
      </div>

      <section className="roles">
        <h2>Platform roles</h2>
        <ul>
          {roles.map((role) => (
            <li key={role}>{role}</li>
          ))}
        </ul>
      </section>
    </section>
  )
}
