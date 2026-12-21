import { useSeasonRole } from '@/lib/league/season-scope'
import { useAuthStore } from '@/stores/auth-store'

/** The user menu: who's signed in and their role in the season being shown. */
export function useNavUser() {
  const session = useAuthStore((s) => s.session)
  const { coachId, isAdmin } = useSeasonRole()
  if (!session) return null
  const parts = [coachId ? 'Coach' : null, isAdmin ? 'Admin' : null].filter(Boolean)
  return {
    name: session.name,
    initials: session.name.slice(0, 2).toUpperCase(),
    role: parts.length ? parts.join(' · ') : 'Not coaching this season',
    coaches: coachId !== null,
  }
}
