// Where a coach plans to play the players they drafted. Private to the coach, so it isn't part of
// the season (everyone gets the season). The API runs the same rules (C# PlannedPositions.cs).
import { CommandError } from './command'
import { playerKey } from './list-rules'
import type { Season, SlotCode } from './types'

/** A player and the position planned for them (null: no plan). */
export type PlannedPosition = {
  player: string
  club: string | null
  position: SlotCode | null
}

/** The positions a season's teams have, each once, in team order. */
export const teamPositions = (season: Season): SlotCode[] => [
  ...new Set(season.settings.slots),
]

/** The plan with one player's position set, or cleared. */
export function planPosition(
  season: Season,
  plan: PlannedPosition[],
  next: PlannedPosition
): PlannedPosition[] {
  const key = playerKey(next)
  if (!season.players.some((p) => playerKey(p) === key))
    throw new CommandError(`${next.player} isn't in this season's AFL lists.`)
  if (next.position && !season.settings.slots.includes(next.position))
    throw new CommandError(
      `Teams don't have that position in ${season.season}.`
    )
  const others = plan.filter((p) => playerKey(p) !== key)
  return next.position ? [...others, next] : others
}

/** How many of a team's places at each position the plan fills. */
export const planCoverage = (season: Season, positions: SlotCode[]) =>
  teamPositions(season).map((position) => ({
    position,
    planned: positions.filter((p) => p === position).length,
    needed: season.settings.slots.filter((s) => s === position).length,
  }))
