import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  createEnvironment,
  type ApplicationEnvironment,
} from '../../api/applications'
import { readApiError } from '../../api/client'

export function EnvironmentPanel({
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
