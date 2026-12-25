import type { Season, SlotCode } from './types'

/** The positions a team starts players in, each once, in team order (no emergencies). */
export const startingPositions = (season: Season): SlotCode[] => [
  ...new Set(season.settings.slots.filter((s) => !s.startsWith('E'))),
]

/**
 * How many players could fill each starting position, and how many a team needs there. A player who
 * could fill two positions counts at both.
 */
export const positionCover = (season: Season, players: SlotCode[][]) =>
  startingPositions(season).map((position) => ({
    position,
    could: players.filter((positions) => positions.includes(position)).length,
    needed: season.settings.slots.filter((s) => s === position).length,
  }))
