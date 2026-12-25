import type { RegisteredApplication } from '../../api/applications'
import type { ApplicationEnvironment } from '../../api/applications'

export function ConfigurationScopeForm({
  applications,
  environments,
  applicationId,
  environmentId,
  onApplicationChange,
  onEnvironmentChange,
}: {
  applications: RegisteredApplication[]
  environments: ApplicationEnvironment[]
  applicationId: string
  environmentId: string
  onApplicationChange: (applicationId: string) => void
  onEnvironmentChange: (environmentId: string) => void
}) {
  return (
    <form className="panel-form">
      <h2>Scope</h2>
      <label>
        Application
        <select
          name="applicationId"
          value={applicationId}
          onChange={(event) => onApplicationChange(event.target.value)}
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
        Environment
        <select
          name="environmentId"
          value={environmentId}
          onChange={(event) => onEnvironmentChange(event.target.value)}
          disabled={!applicationId}
        >
          <option value="">Select an environment</option>
          {environments.map((environment) => (
            <option key={environment.id} value={environment.id}>
              {environment.name}
            </option>
          ))}
        </select>
      </label>
    </form>
  )
}
