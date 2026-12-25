import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  createConfigurationGroup,
  type ConfigurationGroup,
} from '../../api/configurations'
import { readApiError } from '../../api/client'

export function ConfigurationGroupForm({
  applicationId,
  groups,
  onCreated,
}: {
  applicationId: string
  groups: ConfigurationGroup[]
  onCreated: (group: ConfigurationGroup) => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      const group = await createConfigurationGroup(applicationId, {
        name,
        description,
      })
      onCreated(group)
      setName('')
      setDescription('')
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to create the group.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="panel">
      <h2>Groups</h2>
      <form className="inline-form" onSubmit={handleSubmit}>
        <label>
          Group name
          <input
            type="text"
            name="groupName"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Authentication"
            required
          />
        </label>
        <label>
          Description
          <input
            type="text"
            name="groupDescription"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating...' : 'Create group'}
        </button>
      </form>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
      {groups.length === 0 ? (
        <p className="lede">No configuration groups are defined yet.</p>
      ) : (
        <ul className="plain-list">
          {groups.map((group) => (
            <li key={group.id}>
              {group.name}
              {group.description ? ` · ${group.description}` : ''}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
