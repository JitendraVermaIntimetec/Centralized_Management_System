import { useEffect, useState } from 'react'
import {
  fetchApplications,
  fetchEnvironments,
  type ApplicationEnvironment,
  type RegisteredApplication,
} from '../../api/applications'
import {
  fetchConfigurationGroups,
  fetchConfigurations,
  type ConfigurationGroup,
  type ManagedConfiguration,
} from '../../api/configurations'
import { readApiError } from '../../api/client'

export function useConfigurationScope(initialScope?: {
  applicationId: string
  environmentId: string
}) {
  const [applications, setApplications] = useState<RegisteredApplication[]>([])
  const [environments, setEnvironments] = useState<ApplicationEnvironment[]>([])
  const [groups, setGroups] = useState<ConfigurationGroup[]>([])
  const [configurations, setConfigurations] = useState<ManagedConfiguration[]>(
    [],
  )
  const [applicationId, setApplicationId] = useState(
    initialScope?.applicationId ?? '',
  )
  const [environmentId, setEnvironmentId] = useState(
    initialScope?.environmentId ?? '',
  )
  const [canWrite, setCanWrite] = useState(false)
  const [loadError, setLoadError] = useState('')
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
          setLoadError(readApiError(error, 'Unable to load applications.'))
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

  useEffect(() => {
    if (!applicationId) {
      return
    }

    let ignore = false

    Promise.all([
      fetchEnvironments(applicationId),
      fetchConfigurationGroups(applicationId),
    ])
      .then(([loadedEnvironments, loadedGroups]) => {
        if (!ignore) {
          setEnvironments(loadedEnvironments)
          setGroups(loadedGroups.groups)
          setCanWrite(loadedGroups.canWrite)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load configuration scope.'))
        }
      })

    return () => {
      ignore = true
    }
  }, [applicationId])

  useEffect(() => {
    if (!applicationId || !environmentId) {
      return
    }

    let ignore = false

    fetchConfigurations(applicationId, environmentId)
      .then((result) => {
        if (!ignore) {
          setConfigurations(result.configurations)
          setCanWrite(result.canWrite)
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(readApiError(error, 'Unable to load configurations.'))
        }
      })

    return () => {
      ignore = true
    }
  }, [applicationId, environmentId])

  function changeApplication(nextApplicationId: string) {
    setApplicationId(nextApplicationId)
    setEnvironmentId('')
    setEnvironments([])
    setGroups([])
    setConfigurations([])
    setCanWrite(false)
    setLoadError('')
  }

  function changeEnvironment(nextEnvironmentId: string) {
    setEnvironmentId(nextEnvironmentId)
    setConfigurations([])
    setLoadError('')
  }

  function addGroup(group: ConfigurationGroup) {
    setGroups((current) =>
      [...current, group].sort((left, right) =>
        left.name.localeCompare(right.name),
      ),
    )
  }

  function addConfiguration(configuration: ManagedConfiguration) {
    setConfigurations((current) =>
      [...current, configuration].sort((left, right) =>
        left.key.localeCompare(right.key),
      ),
    )
  }

  function replaceConfiguration(updated: ManagedConfiguration) {
    setConfigurations((current) =>
      current.map((configuration) =>
        configuration.id === updated.id ? updated : configuration,
      ),
    )
  }

  return {
    applications,
    environments,
    groups,
    configurations,
    applicationId,
    environmentId,
    canWrite,
    loadError,
    isLoading,
    changeApplication,
    changeEnvironment,
    addGroup,
    addConfiguration,
    replaceConfiguration,
  }
}
