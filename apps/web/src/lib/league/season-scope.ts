// Which season the app is showing. The address can name one (?season=2025, chosen in the season
// switcher); otherwise it's the current season. Every page reads its season through useSeasonYear,
// so a later "league" in the address only needs adding here.
import { useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { currentSeason } from '@/lib/rff/seasons'
import { roleIn, useAuthStore, type SeasonRole } from '@/stores/auth-store'
import { useChosenSeason } from './chosen-season'
import { useLeagueGateway } from './gateway-context'

export const SEASONS_KEY = ['seasons'] as const

/** Every season, oldest first, with where it's up to. */
export function useSeasons() {
  const gateway = useLeagueGateway()
  // The gateway is one instance for the app's lifetime, so it isn't part of the cache key.
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  return useQuery({
    queryKey: SEASONS_KEY,
    queryFn: () => gateway.listSeasons(),
    staleTime: Infinity,
    // After an error only Try again (or coming back to the window) asks again. Otherwise the home
    // page's error, which brings the menu with it, would ask again itself, and go round for ever.
    retryOnMount: false,
  })
}

export type SeasonYear = {
  /** The season being shown; undefined until the list arrives, or when there are no seasons. */
  year: number | undefined
  /** The season the app opens on. */
  current: number | undefined
  isLoading: boolean
  error: Error | null
}

/** The season to show: the one the address names, if it exists, else the current season. */
export function useSeasonYear(): SeasonYear {
  const chosen = useChosenSeason()
  const { data: seasons, isLoading, error } = useSeasons()
  const current = seasons ? currentSeason(seasons) : undefined
  const known = !seasons || seasons.some((s) => s.year === chosen)
  const year = chosen !== undefined && known ? chosen : current
  return {
    year,
    current,
    isLoading,
    error: error ?? (seasons?.length === 0 ? new Error('There are no seasons yet.') : null),
  }
}

/** The signed-in person's coach and admin rights in the season being shown (or the one given). */
export function useSeasonRole(year?: number): SeasonRole {
  const shown = useSeasonYear().year
  const session = useAuthStore((s) => s.session)
  return roleIn(session, year ?? shown)
}

/**
 * Shows another season: puts it in the address, or takes it out for the current season. Does
 * nothing outside a router (view-model tests).
 */
export function useShowSeason() {
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined
  const { current } = useSeasonYear()
  return (year: number) =>
    void router?.navigate({
      to: '.',
      search: (prev) => ({ ...prev, season: year === current ? undefined : year }),
    })
}
