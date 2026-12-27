import { byeRounds } from './afl-rounds'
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

/**
 * Each round with AFL byes: which of these players are off, and the positions that leaves without
 * enough. A position that's short with everyone playing only counts when a bye makes it shorter.
 */
export const byeCover = <T extends { club: string | null; positions: SlotCode[] }>(season: Season, players: T[]) =>
  byeRounds(season).map((round) => {
    const isOff = (p: T) => p.club !== null && round.clubs.includes(p.club)
    const off = players.filter(isOff)
    const playing = players.filter((p) => !isOff(p)).map((p) => p.positions)
    return {
      ...round,
      off,
      short: positionCover(season, playing).filter(
        (c) => c.could < c.needed && off.some((p) => p.positions.includes(c.position))
      ),
    }
  })
