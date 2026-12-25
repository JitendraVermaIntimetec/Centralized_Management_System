import { useEffect, useState } from 'react'
import {
  fetchApplications,
  fetchEnvironments,
  type ApplicationEnvironment,
  type RegisteredApplication,
} from '../api/applications'
import {
  fetchConfigurationGroups,
  fetchConfigurations,
  type ConfigurationGroup,
  type ManagedConfiguration,
} from '../api/configurations'
import { readApiError } from '../api/client'
import { ConfigurationGroupForm } from './configurations/ConfigurationGroupForm'
import { ConfigurationKeyForm } from './configurations/ConfigurationKeyForm'
import { ConfigurationScopeForm } from './configurations/ConfigurationScopeForm'
import { ConfigurationTable } from './configurations/ConfigurationTable'

export function ConfigurationsPage() {
  const [applications, setApplications] = useState<RegisteredApplication[]>([])
  const [environments, setEnvironments] = useState<ApplicationEnvironment[]>([])
  const [groups, setGroups] = useState<ConfigurationGroup[]>([])
  const [configurations, setConfigurations] = useState<ManagedConfiguration[]>(
    [],
  )
  const [applicationId, setApplicationId] = useState('')
  const [environmentId, setEnvironmentId] = useState('')
  const [canWrite, setCanWrite] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let ignore = false

    fetchApplications()
      .then((loadedApplications) => {
        if (!ignore) {
          setApplications(loadedApplications)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load applications.'))
        }
      })
      .finally(() => {
        if (!ignore) {
          setIsLoading(false)
        }
      })

    return () => {
      ignore = true
    }
  }, [])

  useEffect(() => {
    if (!applicationId) {
      return
    }

    let ignore = false

    Promise.all([
      fetchEnvironments(applicationId),
      fetchConfigurationGroups(applicationId),
    ])
      .then(([loadedEnvironments, loadedGroups]) => {
        if (!ignore) {
          setEnvironments(loadedEnvironments)
          setGroups(loadedGroups.groups)
          setCanWrite(loadedGroups.canWrite)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load configuration scope.'))
        }
      })

    return () => {
      ignore = true
    }
  }, [applicationId])

  useEffect(() => {
    if (!applicationId || !environmentId) {
      return
    }

    let ignore = false

    fetchConfigurations(applicationId, environmentId)
      .then((result) => {
        if (!ignore) {
          setConfigurations(result.configurations)
          setCanWrite(result.canWrite)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load configurations.'))
        }
      })

    return () => {
      ignore = true
    }
  }, [applicationId, environmentId])

  function handleApplicationChange(nextApplicationId: string) {
    setApplicationId(nextApplicationId)
    setEnvironmentId('')
    setEnvironments([])
    setGroups([])
    setConfigurations([])
    setCanWrite(false)
    setLoadError('')
  }

  function handleEnvironmentChange(nextEnvironmentId: string) {
    setEnvironmentId(nextEnvironmentId)
    setConfigurations([])
    setLoadError('')
  }

  function replaceConfiguration(updated: ManagedConfiguration) {
    setConfigurations((current) =>
      current.map((configuration) =>
        configuration.id === updated.id ? updated : configuration,
      ),
    )
  }

  if (isLoading) {
    return (
      <section className="page">
        <p className="lede">Loading configurations...</p>
      </section>
    )
  }

  return (
    <section className="page page-wide">
      <header className="page-header">
        <p className="eyebrow">Phase 3</p>
        <h1>Configuration management</h1>
        <p className="lede">
          Create groups and typed keys for one application and environment.
          Published values can be retrieved by that application with a scoped
          credential.
        </p>
      </header>

      {loadError ? <p className="form-error">{loadError}</p> : null}

      {applications.length === 0 ? (
        <p className="lede">No applications are assigned to this account.</p>
      ) : (
        <>
          <ConfigurationScopeForm
            applications={applications}
            environments={environments}
            applicationId={applicationId}
            environmentId={environmentId}
            onApplicationChange={handleApplicationChange}
            onEnvironmentChange={handleEnvironmentChange}
          />

          {applicationId && canWrite ? (
            <ConfigurationGroupForm
              applicationId={applicationId}
              groups={groups}
              onCreated={(group) =>
                setGroups((current) =>
                  [...current, group].sort((left, right) =>
                    left.name.localeCompare(right.name),
                  ),
                )
              }
            />
          ) : null}

          {applicationId && !canWrite && groups.length > 0 ? (
            <section className="panel">
              <h2>Groups</h2>
              <ul className="plain-list">
                {groups.map((group) => (
                  <li key={group.id}>{group.name}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {applicationId && environmentId && canWrite ? (
            <ConfigurationKeyForm
              applicationId={applicationId}
              environmentId={environmentId}
              groups={groups}
              onCreated={(configuration) =>
                setConfigurations((current) =>
                  [...current, configuration].sort((left, right) =>
                    left.key.localeCompare(right.key),
                  ),
                )
              }
            />
          ) : null}

          {applicationId && environmentId ? (
            <section className="panel">
              <h2>Keys</h2>
              <ConfigurationTable
                configurations={configurations}
                canWrite={canWrite}
                onUpdated={replaceConfiguration}
              />
            </section>
          ) : null}
        </>
      )}
    </section>
  )
}
