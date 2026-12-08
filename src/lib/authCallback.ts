import { supabase } from './supabase'

const NEEDS_PASSWORD = 'needs-password'
const AUTH_ERROR = 'auth-error'

/**
 * Emailed links (invite, confirm email, recover) come back with tokens in the URL hash,
 * which the hash router would otherwise treat as a page. Handle them before the app renders:
 * start the session, remember if the person still needs to choose a password, clear the hash.
 */
export async function handleAuthCallback(): Promise<void> {
  const hash = window.location.hash
  if (!hash.includes('access_token=') && !hash.includes('error_description=')) return

  const params = new URLSearchParams(hash.slice(1))
  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')

  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
    if (error) sessionStorage.setItem(AUTH_ERROR, error.message)
    else if (params.get('type') === 'invite' || params.get('type') === 'recovery') {
      sessionStorage.setItem(NEEDS_PASSWORD, '1')
    }
  } else {
    sessionStorage.setItem(AUTH_ERROR, params.get('error_description')?.replace(/\+/g, ' ') ?? 'That link did not work.')
  }

  window.history.replaceState(null, '', window.location.pathname + window.location.search)
}

export const needsPassword = () => sessionStorage.getItem(NEEDS_PASSWORD) === '1'
export const clearNeedsPassword = () => sessionStorage.removeItem(NEEDS_PASSWORD)

/** A one-time message from a failed emailed link, shown on the sign-in screen. */
export function takeAuthError(): string | null {
  const message = sessionStorage.getItem(AUTH_ERROR)
  sessionStorage.removeItem(AUTH_ERROR)
  return message
}
