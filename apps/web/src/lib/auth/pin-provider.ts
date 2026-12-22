import type { AuthProvider } from './types'

/** Coach name + PIN. Preview/dev only until the API's /auth/login exists. */
export const pinProvider: AuthProvider = {
  kind: 'pin',
  options: [{ id: 'pin', label: 'Sign in' }],
  usesPinForm: true,
  async signIn(req) {
    if (req.kind !== 'pin') return null
    // TODO(api): POST /api/auth/login { coachId, pin } -> { token, isAdmin }
    return {
      coachId: req.coachId,
      name: req.coachName,
      // Preview only: VITE_PREVIEW_ADMIN names the coach id that gets admin pages.
      isAdmin: req.coachId === import.meta.env.VITE_PREVIEW_ADMIN,
      token: 'preview',
    }
  },
  async signOut() {},
  knowsWhenSignedOut: false,
  async restore() {
    return null
  },
  authHeaders: (s) => ({ 'x-rff-auth': s.token }),
}
