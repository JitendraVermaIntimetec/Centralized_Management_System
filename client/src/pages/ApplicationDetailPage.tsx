import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  fetchApplication,
  fetchCredentials,
  fetchEnvironments,
  type ApplicationCredential,
  type ApplicationEnvironment,
  type IssuedCredential,
  type RegisteredApplication,
} from '../api/applications'
import { readApiError } from '../api/client'
import { RequireSuperAdmin } from '../auth/RequireSuperAdmin'
import { ApplicationSummaryForm } from './applicationDetail/ApplicationSummaryForm'
import { CredentialTable } from './applicationDetail/CredentialTable'
import { EnvironmentPanel } from './applicationDetail/EnvironmentPanel'
import { IssueCredentialForm } from './applicationDetail/IssueCredentialForm'
import { IssuedSecretPanel } from './applicationDetail/IssuedSecretPanel'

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

  function replaceCredential(updatedCredential: ApplicationCredential) {
    setCredentials((current) =>
      current.map((credential) =>
        credential.id === updatedCredential.id ? updatedCredential : credential,
      ),
    )
  }

  function handleIssued(issued: IssuedCredential) {
    setIssuedSecret(issued.secret)
    setCredentials((current) => [issued.credential, ...current])
  }

  function handleRotated(issued: IssuedCredential) {
    setIssuedSecret(issued.secret)
    replaceCredential(issued.credential)
  }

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
      {issuedSecret ? <IssuedSecretPanel secret={issuedSecret} /> : null}
      <section className="panel">
        <h2>API credentials</h2>
        <IssueCredentialForm
          applicationId={application.id}
          environments={environments}
          onIssued={handleIssued}
        />
        <CredentialTable
          applicationId={application.id}
          credentials={credentials}
          onRotated={handleRotated}
          onRevoked={replaceCredential}
        />
      </section>
    </section>
  )
}
