import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { ConfigurationGroup, ManagedConfiguration } from '../../api/configurations'
import {
  createShareGrant,
  fetchShareGrants,
  fetchShareTargets,
  updateShareGrantStatus,
  type ShareGrant,
  type ShareTarget,
} from '../../api/shareGrants'
import { readApiError } from '../../api/client'

export function ConfigurationShareForm({
  applicationId,
  environmentId,
  groups,
  configurations,
  canWrite,
}: {
  applicationId: string
  environmentId: string
  groups: ConfigurationGroup[]
  configurations: ManagedConfiguration[]
  canWrite: boolean
}) {
  const [targets, setTargets] = useState<ShareTarget[]>([])
  const [grants, setGrants] = useState<ShareGrant[]>([])
  const [targetApplicationId, setTargetApplicationId] = useState('')
  const [scope, setScope] = useState<'group' | 'keys'>('group')
  const [groupId, setGroupId] = useState('')
  const [selectedKeyIds, setSelectedKeyIds] = useState<string[]>([])
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [busyGrantId, setBusyGrantId] = useState('')

  useEffect(() => {
    let ignore = false

    Promise.all([
      canWrite ? fetchShareTargets(applicationId) : Promise.resolve([]),
      fetchShareGrants(applicationId),
    ])
      .then(([loadedTargets, loadedGrants]) => {
        if (!ignore) {
          setTargets(loadedTargets)
          setGrants(loadedGrants.grants)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setErrorMessage(readApiError(error, 'Unable to load share grants.'))
        }
      })

    return () => {
      ignore = true
    }
  }, [applicationId, canWrite])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      const grant = await createShareGrant(applicationId, {
        targetApplicationId,
        environmentId,
        ...(scope === 'group'
          ? { groupId }
          : { configurationIds: selectedKeyIds }),
      })
      setGrants((current) => [grant, ...current])
      setSelectedKeyIds([])
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to create the share grant.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleStatus(grant: ShareGrant, status: 'active' | 'inactive') {
    setErrorMessage('')
    setBusyGrantId(grant.id)
    try {
      const updated = await updateShareGrantStatus(
        applicationId,
        grant.id,
        status,
      )
      setGrants((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to update the share grant.'))
    } finally {
      setBusyGrantId('')
    }
  }

  function toggleKey(configurationId: string) {
    setSelectedKeyIds((current) =>
      current.includes(configurationId)
        ? current.filter((id) => id !== configurationId)
        : [...current, configurationId],
    )
  }

  return (
    <section className="panel">
      <h2>Shared access</h2>
      <p className="lede">
        Grant another application access to this environment. A group grant
        shares non-secret keys in that group, including keys added later.
        Share a secret key by selecting it explicitly. Matching key names do
        not share values on their own.
      </p>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}

      {canWrite ? (
        <form className="inline-form" onSubmit={handleSubmit}>
          <label>
            Target application
            <select
              value={targetApplicationId}
              onChange={(event) => setTargetApplicationId(event.target.value)}
              required
            >
              <option value="">Select application</option>
              {targets.map((target) => (
                <option key={target.id} value={target.id}>
                  {target.name} ({target.appCode})
                </option>
              ))}
            </select>
          </label>
          <label>
            Share
            <select
              value={scope}
              onChange={(event) =>
                setScope(event.target.value as 'group' | 'keys')
              }
            >
              <option value="group">Whole group</option>
              <option value="keys">Selected keys</option>
            </select>
          </label>
          {scope === 'group' ? (
            <label>
              Group
              <select
                value={groupId}
                onChange={(event) => setGroupId(event.target.value)}
                required
              >
                <option value="">Select group</option>
                {groups
                  .filter((group) => group.status === 'active')
                  .map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <fieldset className="checkbox-group">
              <legend>Keys</legend>
              {configurations.map((configuration) => (
                <label key={configuration.id}>
                  <input
                    type="checkbox"
                    checked={selectedKeyIds.includes(configuration.id)}
                    onChange={() => toggleKey(configuration.id)}
                  />
                  {configuration.groupName}.{configuration.key}
                </label>
              ))}
            </fieldset>
          )}
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Sharing...' : 'Create grant'}
          </button>
        </form>
      ) : null}

      {grants.length === 0 ? (
        <p className="lede">No share grants are defined for this application.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Target</th>
                <th>Environment</th>
                <th>Scope</th>
                <th>Status</th>
                {canWrite ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {grants.map((grant) => (
                <tr key={grant.id}>
                  <td>
                    {grant.targetApplicationName} ({grant.targetAppCode})
                  </td>
                  <td>{grant.environmentName}</td>
                  <td>
                    {grant.groupName
                      ? `Group ${grant.groupName} (non-secret keys)`
                      : `${grant.configurationIds.length} key(s)`}
                  </td>
                  <td>{grant.status}</td>
                  {canWrite ? (
                    <td className="table-actions">
                      <button
                        type="button"
                        disabled={busyGrantId === grant.id}
                        onClick={() =>
                          handleStatus(
                            grant,
                            grant.status === 'active' ? 'inactive' : 'active',
                          )
                        }
                      >
                        {grant.status === 'active' ? 'Revoke' : 'Reactivate'}
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
