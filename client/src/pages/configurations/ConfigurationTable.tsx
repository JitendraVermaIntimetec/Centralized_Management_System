import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  updateConfiguration,
  updateConfigurationStatus,
  type ManagedConfiguration,
} from '../../api/configurations'
import { readApiError } from '../../api/client'
import { ConfigurationValueField } from './ConfigurationValueField'
import {
  formatConfigurationValue,
  readClientError,
  readConfigurationValue,
} from './configurationValue'

export function ConfigurationTable({
  configurations,
  canWrite,
  onUpdated,
}: {
  configurations: ManagedConfiguration[]
  canWrite: boolean
  onUpdated: (configuration: ManagedConfiguration) => void
}) {
  const [editingId, setEditingId] = useState('')
  const [draftValue, setDraftValue] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [busyId, setBusyId] = useState('')

  async function handleSave(configuration: ManagedConfiguration) {
    setErrorMessage('')
    setBusyId(configuration.id)
    try {
      const updated = await updateConfiguration(configuration.id, {
        value: readConfigurationValue(configuration.dataType, draftValue),
      })
      onUpdated(updated)
      setEditingId('')
      setDraftValue('')
    } catch (error) {
      setErrorMessage(
        readClientError(error, 'Unable to update the configuration.'),
      )
    } finally {
      setBusyId('')
    }
  }

  async function handleStatus(
    configuration: ManagedConfiguration,
    status: 'active' | 'inactive',
  ) {
    setErrorMessage('')
    setBusyId(configuration.id)
    try {
      onUpdated(await updateConfigurationStatus(configuration.id, status))
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to update the status.'))
    } finally {
      setBusyId('')
    }
  }

  if (configurations.length === 0) {
    return <p className="lede">No keys are defined for this environment yet.</p>
  }

  return (
    <>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Key</th>
              <th>Group</th>
              <th>Type</th>
              <th>Value</th>
              <th>Version</th>
              <th>Status</th>
              <th>History</th>
              {canWrite ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {configurations.map((configuration) => {
              const isEditing = editingId === configuration.id
              const isBusy = busyId === configuration.id

              return (
                <tr key={configuration.id}>
                  <td>{configuration.key}</td>
                  <td>{configuration.groupName}</td>
                  <td>{configuration.dataType}</td>
                  <td>
                    {isEditing ? (
                      <ConfigurationValueField
                        dataType={configuration.dataType}
                        value={draftValue}
                        onChange={setDraftValue}
                      />
                    ) : (
                      formatConfigurationValue(
                        configuration.dataType,
                        configuration.value,
                        configuration.isSecret,
                      )
                    )}
                  </td>
                  <td>{configuration.version}</td>
                  <td>{configuration.status}</td>
                  <td>
                    <Link to={`/configurations/${configuration.id}/history`}>
                      History
                    </Link>
                  </td>
                  {canWrite ? (
                    <td className="table-actions">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSave(configuration)}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingId('')
                              setDraftValue('')
                            }}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={
                              isBusy || configuration.status !== 'active'
                            }
                            onClick={() => {
                              setEditingId(configuration.id)
                              setDraftValue(
                                configuration.isSecret
                                  ? ''
                                  : formatConfigurationValue(
                                      configuration.dataType,
                                      configuration.value,
                                      false,
                                    ),
                              )
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleStatus(
                                configuration,
                                configuration.status === 'active'
                                  ? 'inactive'
                                  : 'active',
                              )
                            }
                          >
                            {configuration.status === 'active'
                              ? 'Deactivate'
                              : 'Activate'}
                          </button>
                        </>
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
