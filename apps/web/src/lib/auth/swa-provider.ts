import { currentSeason, type SeasonSummary } from '@/lib/rff/seasons'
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

/**
 * Azure Static Web Apps built-in auth (Free tier: Microsoft Entra ID, GitHub).
 * Sign-in is a redirect to /.auth/login/{provider}; the platform sets a cookie and
 * forwards x-ms-client-principal to the API, which maps the sign-in to a coach.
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
    window.location.href = `/.auth/login/${encodeURIComponent(req.provider ?? 'aad')}?post_login_redirect_uri=${back}`
    return null
  },
  async signOut() {
    window.location.href = '/.auth/logout'
  },
  async restore() {
    const res = await fetch('/api/me', {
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
