import type { ConfigurationDataType } from '../../api/configurations'

export function ConfigurationValueField({
  dataType,
  value,
  onChange,
}: {
  dataType: ConfigurationDataType
  value: string
  onChange: (value: string) => void
}) {
  if (dataType === 'boolean') {
    return (
      <label>
        Value
        <select
          name="value"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
        >
          <option value="">Select true or false</option>
          <option value="true">true</option>
          <option value="false">false</option>
        </select>
      </label>
    )
  }

  if (dataType === 'json') {
    return (
      <label>
        Value
        <textarea
          name="value"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={4}
          required
        />
      </label>
    )
  }

  return (
    <label>
      Value
      <input
        type={dataType === 'secret' ? 'password' : 'text'}
        name="value"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
      />
    </label>
  )
}
