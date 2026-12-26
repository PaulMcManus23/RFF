import { useSeasons, useSeasonYear } from '@/lib/league/season-scope'
import { isUnderWay } from '@/lib/rff/seasons'

/** Shown until the page to open is there. */
const OPENING = { title: 'Opening RFF…', message: 'Checking where the season is up to.' }

/**
 * The page the app opens on: the draft until the season starts, then the ladder. It goes by the
 * season being shown, so an address naming a past season (?season=2025) opens on its ladder.
 */
export function useHomePage() {
  const { data: seasons } = useSeasons()
  const { year, error } = useSeasonYear()
  const season = seasons?.find((s) => s.year === year)
  if (!season) return { ready: false as const, opening: OPENING, error }
  return {
    ready: true as const,
    opening: OPENING,
    error: null,
    to: isUnderWay(season.status) ? ('/ladder' as const) : ('/draft' as const),
  }
}
