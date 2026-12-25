import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  configurationDataTypes,
  createConfiguration,
  type ConfigurationDataType,
  type ConfigurationGroup,
  type ManagedConfiguration,
} from '../../api/configurations'
import { ConfigurationValueField } from './ConfigurationValueField'
import { readClientError, readConfigurationValue } from './configurationValue'

export function ConfigurationKeyForm({
  applicationId,
  environmentId,
  groups,
  onCreated,
}: {
  applicationId: string
  environmentId: string
  groups: ConfigurationGroup[]
  onCreated: (configuration: ManagedConfiguration) => void
}) {
  const activeGroups = groups.filter((group) => group.status === 'active')
  const [groupId, setGroupId] = useState('')
  const [key, setKey] = useState('')
  const [dataType, setDataType] = useState<ConfigurationDataType>('string')
  const [value, setValue] = useState('')
  const [description, setDescription] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      const configuration = await createConfiguration(
        applicationId,
        environmentId,
        {
          groupId,
          key,
          dataType,
          value: readConfigurationValue(dataType, value),
          description,
        },
      )
      onCreated(configuration)
      setKey('')
      setValue('')
      setDescription('')
    } catch (error) {
      setErrorMessage(
        readClientError(error, 'Unable to create the configuration.'),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="panel-form" onSubmit={handleSubmit}>
      <h2>Add key</h2>
      <label>
        Group
        <select
          name="groupId"
          value={groupId}
          onChange={(event) => setGroupId(event.target.value)}
          required
        >
          <option value="">Select a group</option>
          {activeGroups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Key
        <input
          type="text"
          name="key"
          value={key}
          onChange={(event) => setKey(event.target.value.toUpperCase())}
          placeholder="SUPPORT_EMAIL"
          required
        />
      </label>
      <label>
        Data type
        <select
          name="dataType"
          value={dataType}
          onChange={(event) =>
            setDataType(event.target.value as ConfigurationDataType)
          }
        >
          {configurationDataTypes.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>
      <ConfigurationValueField
        dataType={dataType}
        value={value}
        onChange={setValue}
      />
      <label>
        Description
        <input
          type="text"
          name="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
      <button type="submit" disabled={isSubmitting || activeGroups.length === 0}>
        {isSubmitting ? 'Publishing...' : 'Publish key'}
      </button>
    </form>
  )
}
