import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { fetchSignupStatus } from '../api/auth'
import { readApiError } from '../api/client'
import { useAuth } from '../auth/useAuth'

export function LoginPage() {
  const { user, isLoading, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [signupOpen, setSignupOpen] = useState(false)

  useEffect(() => {
    let ignore = false

    fetchSignupStatus()
      .then((isOpen) => {
        if (!ignore) {
          setSignupOpen(isOpen)
        }
      })
      .catch(() => {
        if (!ignore) {
          setSignupOpen(false)
        }
      })

    return () => {
      ignore = true
    }
  }, [])

  if (!isLoading && user) {
    return <Navigate to="/" replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      await login({ email, password })
      navigate('/', { replace: true })
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to sign in.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">Centralized Management System</p>
        <h1>Sign in</h1>
        <p className="lede">
          Use your platform account to manage configuration and audit activity.
        </p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
        <p className="auth-switch">
          <Link to="/forgot-password">Forgot password?</Link>
        </p>
        {signupOpen ? (
          <p className="auth-switch">
            First time here? <Link to="/signup">Create the Super Admin account</Link>
          </p>
        ) : null}
      </section>
    </main>
  )
}
