import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { fetchSignupStatus } from '../api/auth'
import { readApiError } from '../api/client'
import { useAuth } from '../auth/useAuth'

export function SignupPage() {
  const { user, isLoading, signup } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [signupOpen, setSignupOpen] = useState<boolean | null>(null)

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
          setErrorMessage('Unable to check whether signup is available.')
        }
      })

    return () => {
      ignore = true
    }
  }, [])

  if (!isLoading && user) {
    return <Navigate to="/" replace />
  }

  if (signupOpen === false && !errorMessage) {
    return <Navigate to="/login" replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.')
      return
    }

    setIsSubmitting(true)
    try {
      await signup({ name, email, password })
      navigate('/', { replace: true })
    } catch (error) {
      setErrorMessage(readApiError(error, 'Unable to create the account.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">Centralized Management System</p>
        <h1>Create the first account</h1>
        <p className="lede">
          The first signup becomes the Super Admin. After that, public signup
          closes.
        </p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Name
            <input
              type="text"
              name="name"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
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
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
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
            />
          </label>
          {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
          <button type="submit" disabled={isSubmitting || signupOpen !== true}>
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>
        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </section>
    </main>
  )
}
