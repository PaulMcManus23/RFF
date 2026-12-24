import { create } from 'zustand'

const KEY = 'rff.session'

/** Who someone is in one season: their coach (if they coach in it) and whether they're an admin. */
export type SeasonRole = { coachId: string | null; isAdmin: boolean }

export type SeasonAccess = SeasonRole & { year: number }

export type CoachSession = {
  /** Their coach in the current season (or the only one the sign-in knows). */
  coachId: string
  name: string
  /** Admin in the current season. */
  isAdmin: boolean
  /** API token (JWT). In the preview this is a placeholder. */
  token: string
  /** Their role in each season, when the sign-in says (the API's /me does; the preview PIN doesn't). */
  seasons?: SeasonAccess[]
}

const NO_ROLE: SeasonRole = { coachId: null, isAdmin: false }

/** Someone's role in a season. Without per-season roles, the one coach and admin flag apply to every season. */
export function roleIn(session: CoachSession | null, year: number | undefined): SeasonRole {
  if (!session) return NO_ROLE
  if (!session.seasons) return { coachId: session.coachId || null, isAdmin: session.isAdmin }
  const access = session.seasons.find((s) => s.year === year)
  return access ? { coachId: access.coachId, isAdmin: access.isAdmin } : NO_ROLE
}

/** Admin in at least one season: can open the admin pages (each page checks its own season). */
export const isAdminAnywhere = (session: CoachSession | null) =>
  !!session && (session.isAdmin || !!session.seasons?.some((s) => s.isAdmin))

type AuthState = {
  session: CoachSession | null
  signIn: (session: CoachSession) => void
  signOut: () => void
}

function load(): CoachSession | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as CoachSession) : null
  } catch {
    return null
  }
}

/** False once someone signs out, in this tab or another one. */
export const hasSavedSession = () => load() !== null

function save(session: CoachSession | null) {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session))
    else localStorage.removeItem(KEY)
  } catch {
    // storage unavailable (private mode, sandboxed frame): session lasts for this tab only
  }
}

export const useAuthStore = create<AuthState>()((set) => ({
  session: load(),
  signIn: (session) => {
    save(session)
    set({ session })
  },
  signOut: () => {
    save(null)
    set({ session: null })
  },
}))
