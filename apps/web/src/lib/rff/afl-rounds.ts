// The AFL's rounds: which one a week is played in, and the clubs with a bye in it. A club's players
// can't be named for a round it has off. Mirrors api/src/Rff.Domain/Fixtures/AflByes.cs.
import { CLUBS } from './afl-import'
import { CommandError, type CommandResult } from './command'
import type { AflByes, Round, Season } from './types'

/** The earliest and latest AFL round (the AFL's Opening Round is round 0). */
export const AFL_ROUNDS = { first: 0, last: 30 }

/** The AFL round a round is played in: its own number unless an admin says otherwise. */
export const aflRoundOf = (round: Round) => round.aflRound ?? round.round

/** The clubs with no game in the AFL round this round is played in. None until an admin fetches them. */
export const byesOf = (season: Season, round: Round): string[] => season.aflByes?.[aflRoundOf(round)] ?? []

/** Whether a club's players have no game to play in a round. */
export const hasBye = (season: Season, round: Round, club: string | null) => club !== null && byesOf(season, round).includes(club)

/**
 * The rounds with AFL byes, and the clubs off in each. A season without a fixture yet (often, while
 * it's drafting) has no rounds of its own, so these are the AFL's.
 */
export const byeRounds = (season: Season): { round: number; name: string; clubs: string[] }[] =>
  season.rounds.length
    ? season.rounds
        .map((r) => ({ round: r.round, name: r.name, clubs: byesOf(season, r) }))
        .filter((r) => r.clubs.length)
    : Object.entries(season.aflByes ?? {}).map(([n, clubs]) => ({ round: Number(n), name: `AFL round ${n}`, clubs }))

/**
 * Sets which clubs have a bye in every AFL round, replacing what was known. Teams already named stay
 * as they are.
 */
export function setAflByes(season: Season, byes: AflByes): CommandResult {
  const aflByes: AflByes = {}
  for (const [key, clubs] of Object.entries(byes)) {
    if (!clubs.length) continue
    const round = Number(key)
    if (!Number.isInteger(round) || round < AFL_ROUNDS.first || round > AFL_ROUNDS.last)
      throw new CommandError(`An AFL round is between ${AFL_ROUNDS.first} and ${AFL_ROUNDS.last}.`)
    const unknown = clubs.find((c) => !CLUBS[c])
    if (unknown !== undefined) throw new CommandError(`There's no AFL club ${unknown}.`)
    aflByes[round] = [...new Set(clubs)].sort()
  }
  const rounds = Object.keys(aflByes)
  if (!rounds.length) throw new CommandError('No byes to set.')
  return {
    season: { ...season, aflByes },
    action: 'fixture',
    detail: `AFL byes set for AFL round${rounds.length === 1 ? '' : 's'} ${rounds.join(', ')}`,
  }
}
