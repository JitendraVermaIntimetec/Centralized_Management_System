import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  createEnvironment,
  fetchApplication,
  fetchCredentials,
  fetchEnvironments,
  issueCredential,
  revokeCredential,
  rotateCredential,
  updateApplication,
  type ApplicationCredential,
  type ApplicationEnvironment,
  type RegisteredApplication,
} from '../api/applications'
import { readApiError } from '../api/client'
import { RequireSuperAdmin } from '../auth/RequireSuperAdmin'

export function ApplicationDetailPage() {
  return (
    <RequireSuperAdmin>
      <ApplicationDetail />
    </RequireSuperAdmin>
  )
}

function ApplicationDetail() {
  const { applicationId = '' } = useParams()
  const [application, setApplication] = useState<RegisteredApplication | null>(
    null,
  )
  const [environments, setEnvironments] = useState<ApplicationEnvironment[]>([])
  const [credentials, setCredentials] = useState<ApplicationCredential[]>([])
  const [loadError, setLoadError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [issuedSecret, setIssuedSecret] = useState('')

  useEffect(() => {
    let ignore = false

    Promise.all([
      fetchApplication(applicationId),
      fetchEnvironments(applicationId),
      fetchCredentials(applicationId),
    ])
      .then(([loadedApplication, loadedEnvironments, loadedCredentials]) => {
        if (!ignore) {
          setApplication(loadedApplication)
          setEnvironments(loadedEnvironments)
          setCredentials(loadedCredentials)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load the application.'))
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
  }, [applicationId])

  if (isLoading) {
    return (
      <section className="page">
        <p className="lede">Loading application...</p>
      </section>
    )
  }

  if (!application) {
    return (
      <section className="page">
        <p className="form-error">{loadError || 'Application was not found.'}</p>
        <p>
          <Link to="/applications">Back to applications</Link>
        </p>
      </section>
    )
  }

  return (
    <section className="page page-wide">
      <header className="page-header">
        <p className="eyebrow">Application registry</p>
        <h1>{application.name}</h1>
        <p className="lede">
          Code {application.appCode} cannot be changed. Create environments, then
          issue a credential scoped to those environments.
        </p>
        <p>
          <Link to="/applications">Back to applications</Link>
        </p>
      </header>

      {loadError ? <p className="form-error">{loadError}</p> : null}

      <ApplicationSummaryForm
        application={application}
        onUpdated={setApplication}
      />
      <EnvironmentPanel
        applicationId={application.id}
        environments={environments}
        onCreated={(environment) =>
          setEnvironments((current) =>
            [...current, environment].sort((left, right) =>
              left.name.localeCompare(right.name),
            ),
          )
        }
      />
      {issuedSecret ? (
        <IssuedSecretPanel secret={issuedSecret} />
      ) : null}
      <CredentialPanel
        applicationId={application.id}
        environments={environments}
        credentials={credentials}
        onIssued={(issued) => {
          setIssuedSecret(issued.secret)
          setCredentials((current) => [issued.credential, ...current])
        }}
        onRotated={(issued) => {
          setIssuedSecret(issued.secret)
          setCredentials((current) =>
            current.map((credential) =>
              credential.id === issued.credential.id
                ? issued.credential
                : credential,
            ),
          )
        }}
        onRevoked={(updatedCredential) => {
          setCredentials((current) =>
            current.map((credential) =>
              credential.id === updatedCredential.id
                ? updatedCredential
                : credential,
            ),
          )
        }}
      />
    </section>
  )
}

function ApplicationSummaryForm({
  application,
  onUpdated,
}: {
  application: RegisteredApplication
  onUpdated: (application: RegisteredApplication) => void
}) {
  const [name, setName] = useState(application.name)
  const [description, setDescription] = useState(application.description)
  const [status, setStatus] = useState(application.status)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')
    setIsSubmitting(true)

    try {
      const updatedApplication = await updateApplication(application.id, {
        name,
        description,
        status,
      })
      onUpdated(updatedApplication)
      setSuccessMessage('Application details were updated.')
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to update the application.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="panel-form" onSubmit={handleSubmit}>
      <h2>Application details</h2>
      <label>
        Name
        <input
          type="text"
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </label>
      <label>
        Description
        <textarea
          name="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
        />
      </label>
      <label>
        Status
        <select
          name="status"
          value={status}
          onChange={(event) =>
            setStatus(event.target.value as RegisteredApplication['status'])
          }
        >
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </label>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
      {successMessage ? <p className="form-success">{successMessage}</p> : null}
      <button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Saving...' : 'Save application'}
      </button>
    </form>
  )
}

function EnvironmentPanel({
  applicationId,
  environments,
  onCreated,
}: {
  applicationId: string
  environments: ApplicationEnvironment[]
  onCreated: (environment: ApplicationEnvironment) => void
}) {
  const [name, setName] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      const environment = await createEnvironment(applicationId, name)
      onCreated(environment)
      setName('')
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to create the environment.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="panel">
      <h2>Environments</h2>
      <form className="inline-form" onSubmit={handleSubmit}>
        <label>
          Environment name
          <input
            type="text"
            name="environmentName"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Development"
            required
          />
        </label>
        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating...' : 'Create environment'}
        </button>
      </form>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
      {environments.length === 0 ? (
        <p className="lede">No environments are defined yet.</p>
      ) : (
        <ul className="plain-list">
          {environments.map((environment) => (
            <li key={environment.id}>
              {environment.name} · {environment.status}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function IssuedSecretPanel({ secret }: { secret: string }) {
  return (
    <section className="panel secret-panel">
      <h2>Copy this secret now</h2>
      <p className="lede">
        The platform stores only a hash. This secret will not be shown again.
        Send it as `Authorization: Bearer` to `/api/v1/integration/connection`.
      </p>
      <code className="secret-value">{secret}</code>
    </section>
  )
}

function CredentialPanel({
  applicationId,
  environments,
  credentials,
  onIssued,
  onRotated,
  onRevoked,
}: {
  applicationId: string
  environments: ApplicationEnvironment[]
  credentials: ApplicationCredential[]
  onIssued: (issued: { credential: ApplicationCredential; secret: string }) => void
  onRotated: (issued: { credential: ApplicationCredential; secret: string }) => void
  onRevoked: (credential: ApplicationCredential) => void
}) {
  const [selectedEnvironmentIds, setSelectedEnvironmentIds] = useState<string[]>(
    [],
  )
  const [expiresAt, setExpiresAt] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [busyCredentialId, setBusyCredentialId] = useState('')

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

  async function handleRotate(credentialId: string) {
    setErrorMessage('')
    setBusyCredentialId(credentialId)
    try {
      onRotated(await rotateCredential(applicationId, credentialId))
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to rotate the credential.'))
    } finally {
      setBusyCredentialId('')
    }
  }

  async function handleRevoke(credentialId: string) {
    setErrorMessage('')
    setBusyCredentialId(credentialId)
    try {
      onRevoked(await revokeCredential(applicationId, credentialId))
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to revoke the credential.'))
    } finally {
      setBusyCredentialId('')
    }
  }

  return (
    <section className="panel">
      <h2>API credentials</h2>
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

      {credentials.length === 0 ? (
        <p className="lede">No credentials have been issued yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Environments</th>
                <th>Scopes</th>
                <th>Expires</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {credentials.map((credential) => {
                const isRevoked = credential.revokedAt !== null
                const isBusy = busyCredentialId === credential.id
                return (
                  <tr key={credential.id}>
                    <td>{credential.environmentNames.join(', ')}</td>
                    <td>{credential.scopes.join(', ')}</td>
                    <td>{credential.expiresAt ?? 'None'}</td>
                    <td>{isRevoked ? 'Revoked' : 'Active'}</td>
                    <td className="table-actions">
                      <button
                        type="button"
                        disabled={isRevoked || isBusy}
                        onClick={() => handleRotate(credential.id)}
                      >
                        Rotate
                      </button>
                      <button
                        type="button"
                        disabled={isRevoked || isBusy}
                        onClick={() => handleRevoke(credential.id)}
                      >
                        Revoke
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
