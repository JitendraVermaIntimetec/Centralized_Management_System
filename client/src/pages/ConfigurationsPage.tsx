import { useSearchParams } from 'react-router-dom'
import { ConfigurationGroupForm } from './configurations/ConfigurationGroupForm'
import { ConfigurationKeyForm } from './configurations/ConfigurationKeyForm'
import { ConfigurationScopeForm } from './configurations/ConfigurationScopeForm'
import { ConfigurationShareForm } from './configurations/ConfigurationShareForm'
import { ConfigurationTable } from './configurations/ConfigurationTable'
import { useConfigurationScope } from './configurations/useConfigurationScope'

export function ConfigurationsPage() {
  const [searchParams] = useSearchParams()
  const scope = useConfigurationScope({
    applicationId: searchParams.get('applicationId') ?? '',
    environmentId: searchParams.get('environmentId') ?? '',
  })

  if (scope.isLoading) {
    return (
      <section className="page">
        <p className="lede">Loading configurations...</p>
      </section>
    )
  }

  return (
    <section className="page page-wide">
      <header className="page-header">
        <p className="eyebrow">Phase 4</p>
        <h1>Configuration management</h1>
        <p className="lede">
          Create groups and typed keys for one application and environment.
          Open a key to review version history, and grant selected keys to
          another application.
        </p>
      </header>

      {scope.loadError ? <p className="form-error">{scope.loadError}</p> : null}

      {scope.applications.length === 0 ? (
        <p className="lede">No applications are assigned to this account.</p>
      ) : (
        <>
          <ConfigurationScopeForm
            applications={scope.applications}
            environments={scope.environments}
            applicationId={scope.applicationId}
            environmentId={scope.environmentId}
            onApplicationChange={scope.changeApplication}
            onEnvironmentChange={scope.changeEnvironment}
          />

          {scope.applicationId && scope.canWrite ? (
            <ConfigurationGroupForm
              applicationId={scope.applicationId}
              groups={scope.groups}
              onCreated={scope.addGroup}
            />
          ) : null}

          {scope.applicationId && !scope.canWrite && scope.groups.length > 0 ? (
            <section className="panel">
              <h2>Groups</h2>
              <ul className="plain-list">
                {scope.groups.map((group) => (
                  <li key={group.id}>{group.name}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {scope.applicationId && scope.environmentId && scope.canWrite ? (
            <ConfigurationKeyForm
              key={`${scope.applicationId}:${scope.environmentId}`}
              applicationId={scope.applicationId}
              environmentId={scope.environmentId}
              groups={scope.groups}
              onCreated={scope.addConfiguration}
            />
          ) : null}

          {scope.applicationId && scope.environmentId ? (
            <section className="panel">
              <h2>Keys</h2>
              <ConfigurationTable
                configurations={scope.configurations}
                canWrite={scope.canWrite}
                onUpdated={scope.replaceConfiguration}
              />
            </section>
          ) : null}

          {scope.applicationId && scope.environmentId ? (
            <ConfigurationShareForm
              key={`${scope.applicationId}:${scope.environmentId}:share`}
              applicationId={scope.applicationId}
              environmentId={scope.environmentId}
              groups={scope.groups}
              configurations={scope.configurations}
              canWrite={scope.canWrite}
            />
          ) : null}
        </>
      )}
    </section>
  )
}
