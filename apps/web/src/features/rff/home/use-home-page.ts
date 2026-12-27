import { useSeasons, useSeasonYear } from '@/lib/league/season-scope'
import { isInPlay, isUnderWay } from '@/lib/rff/seasons'
import type { SeasonStatus } from '@/lib/rff/types'

/** Shown until the page to open is there. */
const OPENING = { title: 'Opening RFF…', message: 'Checking where the season is up to.' }

/** The draft until the season starts, its current round while it's played, then the final ladder. */
const pageFor = (status: SeasonStatus) => (isInPlay(status) ? '/rounds' : isUnderWay(status) ? '/ladder' : '/draft')

/**
 * The page the app opens on. It goes by the season being shown, so an address naming a past season
 * (?season=2025) opens on its ladder.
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
    to: pageFor(season.status),
  }
}
