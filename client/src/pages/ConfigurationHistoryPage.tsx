import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  fetchConfiguration,
  fetchConfigurationVersions,
  type ConfigurationVersion,
  type ManagedConfiguration,
} from '../api/configurations'
import { readApiError } from '../api/client'
import { formatConfigurationValue } from './configurations/configurationValue'
import { ConfigurationVersionTable } from './configurationHistory/ConfigurationVersionTable'

export function ConfigurationHistoryPage() {
  const { configurationId = '' } = useParams()
  const [configuration, setConfiguration] =
    useState<ManagedConfiguration | null>(null)
  const [versions, setVersions] = useState<ConfigurationVersion[]>([])
  const [canWrite, setCanWrite] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let ignore = false

    Promise.all([
      fetchConfiguration(configurationId),
      fetchConfigurationVersions(configurationId),
    ])
      .then(([loadedConfiguration, loadedVersions]) => {
        if (!ignore) {
          setConfiguration(loadedConfiguration.configuration)
          setCanWrite(loadedConfiguration.canWrite)
          setVersions(loadedVersions)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load version history.'))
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
  }, [configurationId])

  async function handleRolledBack(updated: ManagedConfiguration) {
    setConfiguration(updated)
    try {
      setVersions(await fetchConfigurationVersions(updated.id))
    } catch (error) {
      setLoadError(readApiError(error, 'Unable to load version history.'))
    }
  }

  if (isLoading) {
    return (
      <section className="page">
        <p className="lede">Loading version history...</p>
      </section>
    )
  }

  if (!configuration) {
    return (
      <section className="page">
        <p className="form-error">
          {loadError || 'Configuration was not found.'}
        </p>
        <p>
          <Link to="/configurations">Back to configurations</Link>
        </p>
      </section>
    )
  }

  const configurationsPath = `/configurations?applicationId=${configuration.applicationId}&environmentId=${configuration.environmentId}`

  return (
    <section className="page page-wide">
      <header className="page-header">
        <p className="eyebrow">Phase 4</p>
        <h1>
          Version history for {configuration.groupName}.{configuration.key}
        </h1>
        <p className="lede">
          Review immutable versions and restore an earlier value as a new
          version. Current value:{' '}
          {formatConfigurationValue(
            configuration.dataType,
            configuration.value,
            configuration.isSecret,
          )}
          . Status: {configuration.status}.
        </p>
        <p>
          <Link to={configurationsPath}>Back to configurations</Link>
        </p>
      </header>

      {loadError ? <p className="form-error">{loadError}</p> : null}

      <section className="panel">
        <h2>Versions</h2>
        <ConfigurationVersionTable
          configuration={configuration}
          versions={versions}
          canWrite={canWrite}
          onRolledBack={handleRolledBack}
        />
      </section>
    </section>
  )
}
