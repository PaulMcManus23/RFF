import { create } from 'zustand'

const KEY = 'rff.session'

export type CoachSession = {
  coachId: string
  name: string
  isAdmin: boolean
  /** API token (JWT). In the preview this is a placeholder. */
  token: string
}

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
