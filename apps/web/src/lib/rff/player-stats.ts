// AFL player stats: what the API has stored for each AFL round, whoever was named.

export type StatRound = {
  /** The AFL's round number: 0 is Opening Round, and finals carry on from the last round. */
  round: number
  name: string
  matches: number
  finished: number
  /** Finished matches whose player stats are stored. */
  loaded: number
  /** ISO time of the last fetch. */
  fetchedAt?: string
}

/** Rounds with finished matches that aren't stored yet. */
export const roundsToLoad = (rounds: StatRound[]) => rounds.filter((r) => r.finished > r.loaded)
