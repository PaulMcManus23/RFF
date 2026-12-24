import { currentSeason, type SeasonSummary } from '@/lib/rff/seasons'
import { trackedFetch } from '@/lib/league/slow-requests'
import type { AuthProvider } from './types'

/** GET /api/me: who the API says is signed in, and their place in each season. */
type Profile = {
  email: string
  name: string
  isMember: boolean
  seasons: (SeasonSummary & { coachId?: string | null; isAdmin: boolean })[]
}

/** Sign-in worked but no admin has linked it to a coach yet. */
export class NotLinkedError extends Error {
  constructor(email: string) {
    super(
      `You're signed in as ${email}, but that isn't linked to a coach yet. Ask an admin to link it.`
    )
    this.name = 'NotLinkedError'
  }
}

const loginUrl = (provider: string, returnTo: string) =>
  `/.auth/login/${encodeURIComponent(provider)}?post_login_redirect_uri=${encodeURIComponent(returnTo)}`

/**
 * Azure Static Web Apps built-in auth, Microsoft only (the GitHub provider is blocked in
 * staticwebapp.config.json).
 * Sign-in is a redirect to /.auth/login/{provider}; the platform sets a cookie and
 * forwards x-ms-client-principal to the API, which maps the sign-in to a coach.
 */
export const swaProvider: AuthProvider = {
  kind: 'swa',
  options: [
    { id: 'aad', label: 'Sign in with Microsoft' },
  ],
  usesPinForm: false,
  knowsWhenSignedOut: true,
  async signIn(req) {
    if (req.kind !== 'redirect') return null
    window.location.href = loginUrl(req.provider ?? 'aad', req.returnTo ?? '/')
    return null
  },
  async signOut() {
    window.location.href = '/.auth/logout'
  },
  // SWA's own sign-in is short and its length can't be set, but Microsoft remembers people for
  // much longer, so this normally comes straight back. It replaces the page, so Back skips it.
  renew(returnTo) {
    window.location.replace(loginUrl('aad', returnTo))
  },
  async restore() {
    const res = await trackedFetch('/api/me', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })
    if (res.status === 401) return null
    if (!res.ok) throw new Error('Could not reach RFF. Try again shortly.')
    const me = (await res.json()) as Profile
    if (!me.isMember) throw new NotLinkedError(me.email)
    const current = me.seasons.find((s) => s.year === currentSeason(me.seasons))
    return {
      coachId: current?.coachId ?? '',
      name: me.name,
      isAdmin: current?.isAdmin ?? false,
      token: '',
      seasons: me.seasons.map((s) => ({
        year: s.year,
        coachId: s.coachId ?? null,
        isAdmin: s.isAdmin,
      })),
    }
  },
  authHeaders: () => ({}),
}
