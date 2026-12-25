// AFL player stats: what the API has stored for each AFL round, whoever was named.
import type { StatLine } from './types'

export type StatRound = {
  /** The AFL's round number: 0 is Opening Round. The AFL's finals aren't kept. */
  round: number
  name: string
  matches: number
  finished: number
  /** Finished matches whose player stats are stored. */
  loaded: number
  /** ISO time of the last fetch. */
  fetchedAt?: string
}

/** What a player did in one match. A club can play twice in a round, so a player can have two. */
export type PlayerGame = Required<StatLine> & { matchId: string; aflId: number; player: string; club: string }

/** An AFL round's stats: how much of it is over, and everyone's games so far. */
export type RoundStats = { round: StatRound; games: PlayerGame[] }

/** Rounds with finished matches that aren't stored yet. */
export const roundsToLoad = (rounds: StatRound[]) => rounds.filter((r) => r.finished > r.loaded)
