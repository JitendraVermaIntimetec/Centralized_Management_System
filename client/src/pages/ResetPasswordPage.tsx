import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { resetPassword } from '../api/auth'
import { readApiError } from '../api/client'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')?.trim() ?? ''
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.')
      return
    }

    setIsSubmitting(true)
    try {
      const message = await resetPassword({ token, password })
      setSuccessMessage(message)
      setPassword('')
      setConfirmPassword('')
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to reset the password.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">Centralized Management System</p>
        <h1>Reset password</h1>
        <p className="lede">Choose a new password for your CMS account.</p>
        {token.length === 0 ? (
          <p className="form-error">This reset link is invalid or has expired.</p>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            <label>
              New password
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                required
                disabled={successMessage.length > 0}
              />
            </label>
            <label>
              Confirm password
              <input
                type="password"
                name="confirmPassword"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                minLength={8}
                required
                disabled={successMessage.length > 0}
              />
            </label>
            {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
            {successMessage ? (
              <p className="form-success">{successMessage}</p>
            ) : null}
            <button
              type="submit"
              disabled={isSubmitting || successMessage.length > 0}
            >
              {isSubmitting ? 'Updating password...' : 'Update password'}
            </button>
          </form>
        )}
        <p className="auth-switch">
          {successMessage ? (
            <>
              Continue to <Link to="/login">Sign in</Link>
            </>
          ) : (
            <>
              Need a new link? <Link to="/forgot-password">Forgot password</Link>
            </>
          )}
        </p>
      </section>
    </main>
  )
}
