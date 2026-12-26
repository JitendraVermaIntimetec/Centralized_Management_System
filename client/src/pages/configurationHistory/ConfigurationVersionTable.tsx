import { useState } from 'react'
import {
  rollbackConfiguration,
  type ConfigurationVersion,
  type ManagedConfiguration,
} from '../../api/configurations'
import { readApiError } from '../../api/client'
import { formatConfigurationValue } from '../configurations/configurationValue'

export function ConfigurationVersionTable({
  configuration,
  versions,
  canWrite,
  onRolledBack,
}: {
  configuration: ManagedConfiguration
  versions: ConfigurationVersion[]
  canWrite: boolean
  onRolledBack: (configuration: ManagedConfiguration) => void
}) {
  const [pendingVersion, setPendingVersion] = useState<number | null>(null)
  const [busyVersion, setBusyVersion] = useState<number | null>(null)
  const [errorMessage, setErrorMessage] = useState('')

  async function handleRollback(version: number) {
    setErrorMessage('')
    setBusyVersion(version)
    try {
      onRolledBack(await rollbackConfiguration(configuration.id, version))
      setPendingVersion(null)
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to restore this version.'))
    } finally {
      setBusyVersion(null)
    }
  }

  if (versions.length === 0) {
    return <p className="lede">No versions are recorded for this key.</p>
  }

  return (
    <>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Version</th>
              <th>Value</th>
              <th>Reason</th>
              <th>Changed by</th>
              <th>When</th>
              {canWrite ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {versions.map((version) => {
              const isCurrent = version.version === configuration.version
              const isPending = pendingVersion === version.version

              return (
                <tr key={version.id}>
                  <td>
                    {version.version}
                    {isCurrent ? ' · current' : ''}
                  </td>
                  <td>
                    {formatConfigurationValue(
                      configuration.dataType,
                      version.value,
                      configuration.isSecret,
                    )}
                  </td>
                  <td>{version.changeReason}</td>
                  <td>{version.createdByName}</td>
                  <td>{new Date(version.createdAt).toLocaleString()}</td>
                  {canWrite ? (
                    <td className="table-actions">
                      {isCurrent ? null : isPending ? (
                        <>
                          <button
                            type="button"
                            disabled={busyVersion === version.version}
                            onClick={() => handleRollback(version.version)}
                          >
                            Confirm restore
                          </button>
                          <button
                            type="button"
                            disabled={busyVersion === version.version}
                            onClick={() => setPendingVersion(null)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={configuration.status !== 'active'}
                          onClick={() => setPendingVersion(version.version)}
                        >
                          Restore
                        </button>
                      )}
                    </td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
