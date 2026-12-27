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

/** Being played right now, finals included. */
export const isInPlay = (status: SeasonStatus) => status === 'in-season' || status === 'finals'

/**
 * The season the app opens on: the one being played, else the newest. So once a season is complete
 * the next takes over as soon as it's being set up, for coaches to prepare for the draft.
 */
export function currentSeason(seasons: SeasonSummary[]): number | undefined {
  const newestFirst = [...seasons].sort((a, b) => b.year - a.year)
  return (newestFirst.find((s) => isInPlay(s.status)) ?? newestFirst[0])?.year
}
