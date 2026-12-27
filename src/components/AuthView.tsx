import { useState, type FormEvent } from 'react'
import {
  ALLOWED_EMAIL_DOMAIN,
  isAllowedStudentEmail,
  isDomainPlaceholder,
} from '../config/university'
import { friendlyAuthError, getBackend, isBackendConfigured } from '../lib/backend'
import { USERNAME_PATTERN } from '../types'
import { IconAlert } from './Icons'

export type AuthScreen = 'sign-in' | 'sign-up' | 'forgot'

interface AuthViewProps {
  initialScreen: AuthScreen
  onBackToAbout: () => void
  onEnterDemo: () => void
  onAuthenticated: (pendingUsername?: string) => void
}

export function AuthView({
  initialScreen,
  onBackToAbout,
  onEnterDemo,
  onAuthenticated,
}: AuthViewProps) {
  const [screen, setScreen] = useState<AuthScreen>(initialScreen)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState<string | null>(null)

  const backendReady = isBackendConfigured()
  const domainIsPlaceholder = isDomainPlaceholder()

  function switchScreen(next: AuthScreen) {
    setScreen(next)
    setErrorMessage(null)
    setInfoMessage(null)
  }

  async function handleSignIn(event: FormEvent) {
    event.preventDefault()
    setErrorMessage(null)
    setInfoMessage(null)

    if (!backendReady) {
      setErrorMessage('Sign-in is not open in this preview yet. Click Try demo to explore Nudge.')
      return
    }

    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedEmail || !password) {
      setErrorMessage('Enter both your email address and password.')
      return
    }

    setSubmitting(true)
    const { error } = await getBackend().auth.signIn.email({
      email: trimmedEmail,
      password,
    })
    setSubmitting(false)

    if (error) {
      if (error.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerificationEmail(trimmedEmail)
      }
      setErrorMessage(friendlyAuthError(error))
      return
    }

    setNeedsVerificationEmail(null)
    onAuthenticated()
  }

  async function handleSignUp(event: FormEvent) {
    event.preventDefault()
    setErrorMessage(null)
    setInfoMessage(null)

    if (!backendReady || domainIsPlaceholder) {
      setErrorMessage('Student sign-up is not open yet. Click Try demo to explore Nudge.')
      return
    }

    const trimmedEmail = email.trim().toLowerCase()
    const cleanUsername = username.trim().toLowerCase()

    if (!isAllowedStudentEmail(trimmedEmail)) {
      setErrorMessage(`Use a university email ending in @${ALLOWED_EMAIL_DOMAIN}.`)
      return
    }

    if (!USERNAME_PATTERN.test(cleanUsername)) {
      setErrorMessage('Username must be 3 to 24 characters using lowercase letters, numbers, hyphens, or underscores.')
      return
    }

    if (password.length < 8) {
      setErrorMessage('Choose a password with at least 8 characters.')
      return
    }

    setSubmitting(true)
    const { data, error } = await getBackend().auth.signUp.email({
      email: trimmedEmail,
      password,
      name: cleanUsername,
      callbackURL: window.location.origin,
    })
    setSubmitting(false)

    if (error) {
      setErrorMessage(friendlyAuthError(error))
      return
    }

    if (data?.session) {
      onAuthenticated(cleanUsername)
      return
    }

    setNeedsVerificationEmail(trimmedEmail)
    setInfoMessage(
      `Account created. Open the verification link we sent to ${trimmedEmail}, then sign in.`
    )
    setPassword('')
    setScreen('sign-in')
  }

  async function handleResendVerification() {
    if (!backendReady || !needsVerificationEmail) return
    setErrorMessage(null)
    setInfoMessage(null)
    setSubmitting(true)
    const { error } = await getBackend().auth.resendVerificationEmail({
      email: needsVerificationEmail,
      callbackURL: window.location.origin,
    })
    setSubmitting(false)

    if (error) {
      setErrorMessage(friendlyAuthError(error))
      return
    }
    setInfoMessage(`If ${needsVerificationEmail} needs verification, a new link has been sent.`)
  }

  async function handleForgotPassword(event: FormEvent) {
    event.preventDefault()
    setErrorMessage(null)
    setInfoMessage(null)

    if (!backendReady) {
      setErrorMessage('Password reset is not available in this preview.')
      return
    }

    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedEmail) {
      setErrorMessage('Enter the email address you signed up with.')
      return
    }

    setSubmitting(true)
    const { error } = await getBackend().auth.requestPasswordReset({
      email: trimmedEmail,
      redirectTo: `${window.location.origin}/?reset=1`,
    })
    setSubmitting(false)

    if (error) {
      setErrorMessage(friendlyAuthError(error))
      return
    }
    setInfoMessage('If an account exists for that email, a reset link is on its way.')
  }

  return (
    <div className="auth-page">
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={onBackToAbout}>
            <span className="brand-mark" aria-hidden="true">N</span>
            <span className="brand-name">Nudge</span>
          </button>

          <div className="topbar-actions">
            <button type="button" className="btn btn-sm btn-on-dark-outline" onClick={onBackToAbout}>
              About
            </button>
            <button type="button" className="btn btn-sm btn-on-dark" onClick={onEnterDemo}>
              Try demo
            </button>
          </div>
        </div>
      </header>

      <main className="auth-wrap">
        <div>
          <h1 className="page-title">
            {screen === 'sign-up' ? 'Create your student account' : screen === 'forgot' ? 'Reset password' : 'Welcome back'}
          </h1>
          <p className="page-subtitle">
            {screen === 'sign-up'
              ? 'Use your university email and pick a short username.'
              : 'Sign in to check your issues and class groups.'}
          </p>
        </div>

        <section className="card" aria-label="Account form">
          {screen !== 'forgot' && (
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={screen === 'sign-in'}
                className={`auth-tab ${screen === 'sign-in' ? 'is-active' : ''}`}
                onClick={() => switchScreen('sign-in')}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={screen === 'sign-up'}
                className={`auth-tab ${screen === 'sign-up' ? 'is-active' : ''}`}
                onClick={() => switchScreen('sign-up')}
              >
                Sign up
              </button>
            </div>
          )}

          {!backendReady && (
            <div className="notice-info" style={{ marginBottom: 16 }}>
              <span>
                This preview is running in demo mode. Choose <strong>Try demo</strong> to explore everything with fake sample data.
              </span>
            </div>
          )}

          {errorMessage && (
            <div className="notice-yellow" role="alert" style={{ marginBottom: 16 }}>
              <IconAlert size={18} />
              <span>{errorMessage}</span>
            </div>
          )}

          {infoMessage && (
            <div className="notice-mint" role="status" style={{ marginBottom: 16 }}>
              <span>{infoMessage}</span>
            </div>
          )}

          {screen === 'sign-in' && (
            <form className="form-stack" onSubmit={handleSignIn} noValidate>
              <div className="field">
                <label htmlFor="signin-email">University email</label>
                <input
                  id="signin-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder={domainIsPlaceholder ? 'you@university' : `you@${ALLOWED_EMAIL_DOMAIN}`}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="signin-password">Password</label>
                <input
                  id="signin-password"
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign in'}
              </button>

              {needsVerificationEmail && (
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  onClick={handleResendVerification}
                  disabled={submitting}
                >
                  Resend verification email
                </button>
              )}

              <div>
                <button type="button" className="btn-link" onClick={() => switchScreen('forgot')}>
                  Forgot your password?
                </button>
              </div>
            </form>
          )}

          {screen === 'sign-up' && (
            <form className="form-stack" onSubmit={handleSignUp} noValidate>
              <div className="field">
                <label htmlFor="signup-email">University email</label>
                <input
                  id="signup-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder={domainIsPlaceholder ? 'you@university' : `you@${ALLOWED_EMAIL_DOMAIN}`}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <p className="field-hint">
                  {domainIsPlaceholder
                    ? 'Your university email address will be added before launch.'
                    : `Must end with @${ALLOWED_EMAIL_DOMAIN}.`}
                </p>
              </div>

              <div className="field">
                <label htmlFor="signup-username">Username</label>
                <input
                  id="signup-username"
                  className="input"
                  type="text"
                  autoComplete="username"
                  placeholder="e.g. amina_w"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
                <p className="field-hint">
                  3 to 24 lowercase letters, numbers, hyphens, or underscores.
                </p>
              </div>

              <div className="field">
                <label htmlFor="signup-password">Password</label>
                <input
                  id="signup-password"
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <p className="field-hint">At least 8 characters.</p>
              </div>

              <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
                {submitting ? 'Creating account...' : 'Create account'}
              </button>
            </form>
          )}

          {screen === 'forgot' && (
            <form className="form-stack" onSubmit={handleForgotPassword} noValidate>
              <div className="field">
                <label htmlFor="reset-email">University email</label>
                <input
                  id="reset-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder={domainIsPlaceholder ? 'you@university' : `you@${ALLOWED_EMAIL_DOMAIN}`}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
                {submitting ? 'Sending link...' : 'Send reset link'}
              </button>

              <div>
                <button type="button" className="btn-link" onClick={() => switchScreen('sign-in')}>
                  Back to sign in
                </button>
              </div>
            </form>
          )}
        </section>

        <div className="card-soft">
          <p style={{ margin: '0 0 12px' }}>
            Want to look around without an account?
          </p>
          <button type="button" className="btn btn-secondary btn-full" onClick={onEnterDemo}>
            Try demo with sample data
          </button>
        </div>
      </main>
    </div>
  )
}
