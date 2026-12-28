import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  issueCredential,
  type ApplicationEnvironment,
  type IssuedCredential,
} from '../../api/applications'
import { readApiError } from '../../api/client'

export function IssueCredentialForm({
  applicationId,
  environments,
  onIssued,
}: {
  applicationId: string
  environments: ApplicationEnvironment[]
  onIssued: (issued: IssuedCredential) => void
}) {
  const [selectedEnvironmentIds, setSelectedEnvironmentIds] = useState<string[]>(
    [],
  )
  const [expiresAt, setExpiresAt] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  function toggleEnvironment(environmentId: string) {
    setSelectedEnvironmentIds((current) =>
      current.includes(environmentId)
        ? current.filter((id) => id !== environmentId)
        : [...current, environmentId],
    )
  }

  async function handleIssue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')

    if (selectedEnvironmentIds.length === 0) {
      setErrorMessage('Select at least one environment.')
      return
    }

    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
      setErrorMessage('Expiry must be in the future.')
      return
    }

    setIsSubmitting(true)
    try {
      const issued = await issueCredential(applicationId, {
        environmentIds: selectedEnvironmentIds,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      })
      onIssued(issued)
      setSelectedEnvironmentIds([])
      setExpiresAt('')
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to issue the credential.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="panel-form nested-form" onSubmit={handleIssue}>
      <fieldset className="checkbox-group">
        <legend>Allowed environments</legend>
        {environments.length === 0 ? (
          <p className="lede">Create an environment before issuing a credential.</p>
        ) : (
          environments.map((environment) => (
            <label key={environment.id} className="checkbox-row">
              <input
                type="checkbox"
                checked={selectedEnvironmentIds.includes(environment.id)}
                onChange={() => toggleEnvironment(environment.id)}
              />
              {environment.name}
            </label>
          ))
        )}
      </fieldset>
      <label>
        Expiry (optional)
        <input
          type="datetime-local"
          name="expiresAt"
          min={earliestExpiry()}
          value={expiresAt}
          onChange={(event) => setExpiresAt(event.target.value)}
        />
      </label>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
      <button
        type="submit"
        disabled={isSubmitting || environments.length === 0}
      >
        {isSubmitting ? 'Issuing...' : 'Issue credential'}
      </button>
    </form>
  )
}

function earliestExpiry(): string {
  const nextMinute = new Date(Date.now() + 60_000)
  const localTime = new Date(
    nextMinute.getTime() - nextMinute.getTimezoneOffset() * 60_000,
  )
  return localTime.toISOString().slice(0, 16)
}
