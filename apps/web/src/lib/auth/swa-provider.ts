import type { AuthProvider } from './types'

/**
 * Azure Static Web Apps built-in auth (Free tier: Microsoft Entra ID, GitHub).
 * Sign-in is a redirect to /.auth/login/{provider}; the platform sets a cookie and
 * forwards x-ms-client-principal to the API, which maps the email to a coach.
 */
export const swaProvider: AuthProvider = {
  kind: 'swa',
  options: [
    { id: 'aad', label: 'Sign in with Microsoft' },
    { id: 'github', label: 'Sign in with GitHub' },
  ],
  usesPinForm: false,
  async signIn(req) {
    if (req.kind !== 'redirect') return null
    const back = encodeURIComponent(req.returnTo ?? '/')
    window.location.href = `/.auth/login/aad?post_login_redirect_uri=${back}`
    return null
  },
  async signOut() {
    window.location.href = '/.auth/logout'
  },
  async restore() {
    // TODO(api): GET /api/me (the API reads x-ms-client-principal) -> coach session
    return null
  },
  authHeaders: () => ({}),
}
