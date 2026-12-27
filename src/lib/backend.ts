import { createClient } from '@aws-amplifygen3/backend-client-js'

const backendUrl = import.meta.env.AMPLIFY_BACKEND_URL?.trim() ?? ''
const publishableKey = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY?.trim() ?? ''

export function isBackendConfigured(): boolean {
  return Boolean(backendUrl && publishableKey)
}

let cachedClient: ReturnType<typeof createClient> | undefined

export function getBackend() {
  if (!isBackendConfigured()) {
    throw new Error('Service is not connected for this preview.')
  }
  if (!cachedClient) {
    cachedClient = createClient(backendUrl, publishableKey)
  }
  return cachedClient
}

export function friendlyAuthError(error: { code?: string; message?: string; status?: number } | null): string {
  if (!error) return 'Something went wrong. Please try again.'
  if (error.status === 0) return 'Could not connect right now. Check your internet and try again.'

  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'That email or password did not match.'
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'An account with that email already exists. Try signing in instead.'
    case 'EMAIL_NOT_VERIFIED':
      return 'Please verify your email first. Open the link we sent to your inbox.'
    case 'PASSWORD_TOO_SHORT':
      return 'Your password must be at least 8 characters long.'
    case 'over_request_rate_limit':
      return 'Too many tries in a short time. Please wait a minute and try again.'
    case 'EMAIL_PASSWORD_SIGN_UP_DISABLED':
      return 'New sign-ups are currently closed.'
    case 'DATABASE_UNAVAILABLE':
    case 'DATABASE_CONNECTION_LIMIT':
      return 'Nudge is waking up. Please wait a moment and try again.'
    default:
      return error.message || 'Could not complete that request. Please try again.'
  }
}

export function friendlyDataError(error: { code?: string; message?: string } | null): string {
  if (!error) return 'Something went wrong. Please try again.'

  switch (error.code) {
    case '42501':
      return 'You do not have permission to do that.'
    case 'WRITE_CONFLICT':
      return 'Could not save this change. Make sure your university email is verified.'
    case 'PGRST205':
      return 'This feature is not ready yet. Please try again shortly.'
    case 'DB_UNAVAILABLE':
      return 'Nudge is waking up. Please wait a moment and try again.'
    default:
      return error.message || 'Could not complete that request.'
  }
}
