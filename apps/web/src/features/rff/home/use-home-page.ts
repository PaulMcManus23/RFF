import { useSeasons, useSeasonYear } from '@/lib/league/season-scope'
import { isUnderWay } from '@/lib/rff/seasons'

/**
 * The page the app opens on: the draft until the season starts, then the ladder. It goes by the
 * season being shown, so an address naming a past season (?season=2025) opens on its ladder.
 */
export function useHomePage() {
  const { data: seasons } = useSeasons()
  const { year, isLoading, error } = useSeasonYear()
  const season = seasons?.find((s) => s.year === year)
  if (!season) return { ready: false as const, isLoading, error }
  return {
    ready: true as const,
    to: isUnderWay(season.status) ? ('/ladder' as const) : ('/draft' as const),
  }
}
