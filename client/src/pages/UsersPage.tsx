import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { ApplicationRole } from '../api/auth'
import {
  fetchApplications,
  mapUserToApplication,
  type RegisteredApplication,
} from '../api/applications'
import { readApiError } from '../api/client'
import { createUser, fetchUsers, type ManagedUser } from '../api/users'
import { RequireSuperAdmin } from '../auth/RequireSuperAdmin'
import { applicationRoleOptions, roleLabel } from '../roles'

export function UsersPage() {
  return (
    <RequireSuperAdmin>
      <UserAdministration />
    </RequireSuperAdmin>
  )
}

function UserAdministration() {
  const [applications, setApplications] = useState<RegisteredApplication[]>([])
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [loadError, setLoadError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let ignore = false

    Promise.all([fetchApplications(), fetchUsers()])
      .then(([loadedApplications, loadedUsers]) => {
        if (!ignore) {
          setApplications(loadedApplications)
          setUsers(loadedUsers)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load users.'))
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

  async function refreshUsers() {
    const loadedUsers = await fetchUsers()
    setUsers(loadedUsers)
  }

  return (
    <section className="page page-wide">
      <header className="page-header">
        <p className="eyebrow">User administration</p>
        <h1>Create users and assign roles</h1>
        <p className="lede">
          Create a user under an application, or map an existing user by
          application id.
        </p>
      </header>

      {loadError ? <p className="form-error">{loadError}</p> : null}
      {isLoading ? <p className="lede">Loading users...</p> : null}

      <div className="form-grid">
        <CreateUserForm
          applications={applications}
          onCreated={refreshUsers}
        />
        <MapUserForm applications={applications} onMapped={refreshUsers} />
      </div>

      <section className="panel">
        <h2>Users and memberships</h2>
        {!isLoading && users.length === 0 ? (
          <p className="lede">No users are available yet.</p>
        ) : null}
        {users.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Account role</th>
                  <th>Applications</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>{roleLabel(user.role)}</td>
                    <td>
                      {user.memberships.length === 0
                        ? 'None'
                        : user.memberships
                            .map(
                              (membership) =>
                                `${membership.applicationName} (${membership.appCode}, ${membership.applicationId}) · ${roleLabel(membership.role)}`,
                            )
                            .join('; ')}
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

type ApplicationFormsProps = {
  applications: RegisteredApplication[]
  onCreated?: () => Promise<void>
  onMapped?: () => Promise<void>
}

function CreateUserForm({
  applications,
  onCreated,
}: ApplicationFormsProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [applicationId, setApplicationId] = useState('')
  const [role, setRole] = useState<ApplicationRole>('developer')
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')
    setIsSubmitting(true)

    try {
      const user = await createUser({
        name,
        email,
        password,
        role,
        applicationId,
      })
      setName('')
      setEmail('')
      setPassword('')
      setSuccessMessage(`${user.name} was created and mapped to the application.`)
      await onCreated?.()
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to create the user.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="panel-form" onSubmit={handleSubmit}>
      <h2>Create user</h2>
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
        Email
        <input
          type="email"
          name="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </label>
      <label>
        Password
        <input
          type="password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={8}
          required
        />
      </label>
      <label>
        Application
        <select
          name="applicationId"
          value={applicationId}
          onChange={(event) => setApplicationId(event.target.value)}
          required
        >
          <option value="">Select an application</option>
          {applications.map((application) => (
            <option key={application.id} value={application.id}>
              {application.name} ({application.appCode})
            </option>
          ))}
        </select>
      </label>
      <label>
        Role
        <select
          name="role"
          value={role}
          onChange={(event) => setRole(event.target.value as ApplicationRole)}
        >
          {applicationRoleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
      {successMessage ? <p className="form-success">{successMessage}</p> : null}
      <button type="submit" disabled={isSubmitting || applications.length === 0}>
        {isSubmitting ? 'Creating...' : 'Create user'}
      </button>
    </form>
  )
}

function MapUserForm({ applications, onMapped }: ApplicationFormsProps) {
  const [email, setEmail] = useState('')
  const [selectedApplicationId, setSelectedApplicationId] = useState('')
  const [applicationId, setApplicationId] = useState('')
  const [role, setRole] = useState<ApplicationRole>('developer')
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')

    const mappedApplicationId = applicationId.trim() || selectedApplicationId
    if (!mappedApplicationId) {
      setErrorMessage('Select an application or enter an application id.')
      return
    }

    setIsSubmitting(true)
    try {
      await mapUserToApplication({
        applicationId: mappedApplicationId,
        email,
        role,
      })
      setEmail('')
      setApplicationId('')
      setSuccessMessage('The user was mapped to the application.')
      await onMapped?.()
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to map the user.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="panel-form" onSubmit={handleSubmit}>
      <h2>Map existing user</h2>
      <label>
        Existing email
        <input
          type="email"
          name="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </label>
      <label>
        Application
        <select
          name="selectedApplicationId"
          value={selectedApplicationId}
          onChange={(event) => setSelectedApplicationId(event.target.value)}
        >
          <option value="">Select an application</option>
          {applications.map((application) => (
            <option key={application.id} value={application.id}>
              {application.name} ({application.appCode}) · {application.id}
            </option>
          ))}
        </select>
      </label>
      <label>
        Application id
        <input
          type="text"
          name="applicationId"
          value={applicationId}
          onChange={(event) => setApplicationId(event.target.value)}
          placeholder="Paste an application id"
        />
      </label>
      <label>
        Role
        <select
          name="role"
          value={role}
          onChange={(event) => setRole(event.target.value as ApplicationRole)}
        >
          {applicationRoleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
      {successMessage ? <p className="form-success">{successMessage}</p> : null}
      <button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Mapping...' : 'Map user'}
      </button>
    </form>
  )
}
