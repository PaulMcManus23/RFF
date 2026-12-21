import type { SeasonStatus } from './types'

/** A season in the season switcher's list. */
export type SeasonSummary = { year: number; status: SeasonStatus }

/** Being played, or played out: the season has started. */
const underWay: Record<SeasonStatus, boolean> = {
  setup: false,
  drafting: false,
  'in-season': true,
  finals: true,
  complete: true,
}

export const isUnderWay = (status: SeasonStatus) => underWay[status]

/**
 * The season the app opens on: the newest one being played (or played out). A season still being
 * set up or drafted only becomes the default once it starts, unless it's the only one there is.
 */
export function currentSeason(seasons: SeasonSummary[]): number | undefined {
  const newestFirst = [...seasons].sort((a, b) => b.year - a.year)
  return (newestFirst.find((s) => underWay[s.status]) ?? newestFirst[0])?.year
}
