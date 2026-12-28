import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  updateApplication,
  type RegisteredApplication,
} from '../../api/applications'
import { readApiError } from '../../api/client'

export function ApplicationSummaryForm({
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
