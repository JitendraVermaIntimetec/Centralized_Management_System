import { useState } from 'react'
import {
  revokeCredential,
  rotateCredential,
  type ApplicationCredential,
  type IssuedCredential,
} from '../../api/applications'
import { readApiError } from '../../api/client'
import {
  credentialDisplayStatus,
  formatCredentialExpiry,
} from './credentialStatus'

export function CredentialTable({
  applicationId,
  credentials,
  onRotated,
  onRevoked,
}: {
  applicationId: string
  credentials: ApplicationCredential[]
  onRotated: (issued: IssuedCredential) => void
  onRevoked: (credential: ApplicationCredential) => void
}) {
  const [errorMessage, setErrorMessage] = useState('')
  const [busyCredentialId, setBusyCredentialId] = useState('')

  async function handleRotate(credentialId: string) {
    setErrorMessage('')
    setBusyCredentialId(credentialId)
    try {
      onRotated(await rotateCredential(applicationId, credentialId))
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to rotate the credential.'))
    } finally {
      setBusyCredentialId('')
    }
  }

  async function handleRevoke(credentialId: string) {
    setErrorMessage('')
    setBusyCredentialId(credentialId)
    try {
      onRevoked(await revokeCredential(applicationId, credentialId))
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to revoke the credential.'))
    } finally {
      setBusyCredentialId('')
    }
  }

  if (credentials.length === 0) {
    return <p className="lede">No credentials have been issued yet.</p>
  }

  return (
    <>
      {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Environments</th>
              <th>Scopes</th>
              <th>Expires</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {credentials.map((credential) => {
              const status = credentialDisplayStatus(credential)
              const isBusy = busyCredentialId === credential.id
              const canRotate = status === 'Active'
              const canRevoke = status !== 'Revoked'

              return (
                <tr key={credential.id}>
                  <td>{credential.environmentNames.join(', ')}</td>
                  <td>{credential.scopes.join(', ')}</td>
                  <td>{formatCredentialExpiry(credential.expiresAt)}</td>
                  <td>{status}</td>
                  <td className="table-actions">
                    <button
                      type="button"
                      disabled={!canRotate || isBusy}
                      onClick={() => handleRotate(credential.id)}
                    >
                      Rotate
                    </button>
                    <button
                      type="button"
                      disabled={!canRevoke || isBusy}
                      onClick={() => handleRevoke(credential.id)}
                    >
                      Revoke
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
