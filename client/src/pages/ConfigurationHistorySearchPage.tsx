import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  fetchApplications,
  fetchEnvironments,
  type ApplicationEnvironment,
  type RegisteredApplication,
} from '../api/applications'
import {
  fetchConfigurationGroups,
  localHistoryDayBound,
  searchConfigurationHistory,
  type ConfigurationGroup,
  type ConfigurationHistorySearchResult,
} from '../api/configurations'
import { readApiError } from '../api/client'
import { formatConfigurationValue } from './configurations/configurationValue'

export function ConfigurationHistorySearchPage() {
  const [applications, setApplications] = useState<RegisteredApplication[]>([])
  const [environments, setEnvironments] = useState<ApplicationEnvironment[]>([])
  const [groups, setGroups] = useState<ConfigurationGroup[]>([])
  const [applicationId, setApplicationId] = useState('')
  const [environmentId, setEnvironmentId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [searchText, setSearchText] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [results, setResults] = useState<ConfigurationHistorySearchResult[]>([])
  const [loadError, setLoadError] = useState('')
  const [searchError, setSearchError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSearching, setIsSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [resultsTruncated, setResultsTruncated] = useState(false)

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
        }
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setLoadError(
            readApiError(error, 'Unable to load history filters.'),
          )
        }
      })

    return () => {
      ignore = true
    }
  }, [applicationId])

  function changeApplication(nextApplicationId: string) {
    setApplicationId(nextApplicationId)
    setEnvironmentId('')
    setGroupId('')
    setEnvironments([])
    setGroups([])
    setResults([])
    setHasSearched(false)
    setResultsTruncated(false)
    setSearchError('')
    setLoadError('')
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSearchError('')

    if (!applicationId) {
      setSearchError('Select an application to search history.')
      return
    }

    setIsSearching(true)
    try {
      const loadedSearch = await searchConfigurationHistory({
        applicationId,
        ...(environmentId ? { environmentId } : {}),
        ...(groupId ? { groupId } : {}),
        ...(searchText.trim() ? { q: searchText.trim() } : {}),
        ...(fromDate ? { from: localHistoryDayBound(fromDate, 'start') } : {}),
        ...(toDate ? { to: localHistoryDayBound(toDate, 'end') } : {}),
      })
      setResults(loadedSearch.results)
      setResultsTruncated(loadedSearch.truncated)
      setHasSearched(true)
    } catch (error) {
      setSearchError(readApiError(error, 'Unable to search configuration history.'))
    } finally {
      setIsSearching(false)
    }
  }

  if (isLoading) {
    return (
      <section className="page">
        <p className="lede">Loading history search...</p>
      </section>
    )
  }

  return (
    <section className="history-page">
      <header className="history-header">
        <div className="page-header">
          <p className="eyebrow">Phase 4</p>
          <h1>Configuration history</h1>
        </div>
        <form className="history-toolbar" onSubmit={handleSearch}>
          <label>
            Search
            <input
              type="search"
              name="historySearch"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Key or change reason"
            />
          </label>
          <label>
            Application
            <select
              name="applicationId"
              value={applicationId}
              onChange={(event) => changeApplication(event.target.value)}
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
            Environment
            <select
              name="environmentId"
              value={environmentId}
              onChange={(event) => setEnvironmentId(event.target.value)}
              disabled={!applicationId}
            >
              <option value="">All environments</option>
              {environments.map((environment) => (
                <option key={environment.id} value={environment.id}>
                  {environment.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Group
            <select
              name="groupId"
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
              disabled={!applicationId}
            >
              <option value="">All groups</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            From
            <input
              type="date"
              name="fromDate"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </label>
          <label>
            To
            <input
              type="date"
              name="toDate"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
            />
          </label>
          <button type="submit" disabled={isSearching}>
            {isSearching ? 'Searching...' : 'Search'}
          </button>
        </form>
      </header>

      <section className="history-results panel">
        {loadError ? <p className="form-error">{loadError}</p> : null}
        {searchError ? <p className="form-error">{searchError}</p> : null}
        <h2>Configurations</h2>
        {!hasSearched ? (
          <p className="lede">
            Choose an application and search to list its configurations.
          </p>
        ) : null}
        {hasSearched && results.length === 0 ? (
          <p className="lede">No configurations match these filters.</p>
        ) : null}
        {resultsTruncated ? (
          <p className="lede">
            Showing the 200 most recently changed matching configurations.
          </p>
        ) : null}
        {results.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Changed</th>
                  <th>Application</th>
                  <th>Environment</th>
                  <th>Group</th>
                  <th>Key</th>
                  <th>Version</th>
                  <th>Value</th>
                  <th>Status</th>
                  <th>History</th>
                </tr>
              </thead>
              <tbody>
                {results.map((result) => (
                  <tr key={result.id}>
                    <td>{new Date(result.createdAt).toLocaleString()}</td>
                    <td>{result.applicationName}</td>
                    <td>{result.environmentName}</td>
                    <td>{result.groupName}</td>
                    <td>{result.key}</td>
                    <td>{result.version}</td>
                    <td>
                      {formatConfigurationValue(
                        result.dataType,
                        result.value,
                        result.isSecret,
                      )}
                    </td>
                    <td>{result.status}</td>
                    <td>
                      <Link to={`/configurations/${result.id}/history`}>
                        Open
                      </Link>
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
