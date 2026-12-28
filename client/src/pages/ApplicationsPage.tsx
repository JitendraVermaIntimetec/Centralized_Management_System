import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  fetchApplications,
  registerApplication,
  type RegisteredApplication,
} from '../api/applications'
import { readApiError } from '../api/client'
import { RequireSuperAdmin } from '../auth/RequireSuperAdmin'

export function ApplicationsPage() {
  return (
    <RequireSuperAdmin>
      <ApplicationRegistry />
    </RequireSuperAdmin>
  )
}

function ApplicationRegistry() {
  const [applications, setApplications] = useState<RegisteredApplication[]>([])
  const [name, setName] = useState('')
  const [appCode, setAppCode] = useState('')
  const [description, setDescription] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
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
          setErrorMessage(readApiError(error, 'Unable to load applications.'))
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')
    setIsSubmitting(true)

    try {
      const application = await registerApplication({
        name,
        appCode,
        description,
      })
      setApplications((current) =>
        [...current, application].sort((left, right) =>
          left.name.localeCompare(right.name),
        ),
      )
      setName('')
      setAppCode('')
      setDescription('')
      setSuccessMessage(
        `${application.name} is registered. Application id: ${application.id}`,
      )
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to register the application.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="page">
      <header className="page-header">
        <p className="eyebrow">Application registry</p>
        <h1>Register applications</h1>
        <p className="lede">
          Create an application, then open it to add environments and issue API
          credentials.
        </p>
      </header>

      <form className="panel-form" onSubmit={handleSubmit}>
        <h2>New application</h2>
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
          Application code
          <input
            type="text"
            name="appCode"
            value={appCode}
            onChange={(event) => setAppCode(event.target.value)}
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
        {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
        {successMessage ? <p className="form-success">{successMessage}</p> : null}
        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Registering...' : 'Register application'}
        </button>
      </form>

      <section className="panel">
        <h2>Registered applications</h2>
        {isLoading ? <p className="lede">Loading applications...</p> : null}
        {!isLoading && applications.length === 0 ? (
          <p className="lede">No applications are registered yet.</p>
        ) : null}
        {applications.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Code</th>
                  <th>Application id</th>
                  <th>Status</th>
                  <th>Manage</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((application) => (
                  <tr key={application.id}>
                    <td>{application.name}</td>
                    <td>{application.appCode}</td>
                    <td>
                      <code>{application.id}</code>
                    </td>
                    <td>{application.status}</td>
                    <td>
                      <Link to={`/applications/${application.id}`}>Open</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </section>
  )
}
