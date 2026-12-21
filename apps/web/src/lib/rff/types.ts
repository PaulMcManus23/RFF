export type Position = 'F' | 'M' | 'T' | 'R'
export type SlotCode = Position | 'EF' | 'EM' | 'ET' | 'ER'

export type Slot = {
  pos: SlotCode
  player: string
  club: string | null
  /** Points scored; null when the player did not play or has no score yet. */
  points: number | null
  /** Admin ruling: treat as not played even if a score is recorded. */
  dnp?: boolean
  note?: string
}

export type Match = {
  home: string
  away: string
  homeLineup: Slot[]
  awayLineup: Slot[]
}

export type Stage = 'regular' | 'finals1' | 'prelim' | 'grand'

export type Round = {
  round: number
  stage: Stage
  name: string
  matches: Match[]
}

/**
 * A coach's place in one season. The line-up of coaches changes from season to season,
 * so each season carries its own list. `personId` is the league member behind it,
 * stable across seasons: it links sign-in, history and records.
 */
export type Coach = {
  /** Season-scoped id used by fixtures, lists and lineups in this season. */
  id: string
  personId: string
  name: string
  draftPosition: number
  owed: number
  paid: boolean
}

export type ListEntry = {
  pick: string
  player: string
  club: string | null
  change: boolean
}

export type SeasonSettings = {
  entryFee: number
  sowAmount: number
  prizeSplit: number[]
  pointsWin: number
  pointsDraw: number
  pointsBye: number
  finalsFormat: 'top4'
  changesAllowed: number
  slots: SlotCode[]
}

export type HonourRollEntry = {
  year: number
  winner: string
  runnerUp: string | null
}

export type RecordScore = {
  round: string
  year: number
  coach: string
  score: number
}

export type Season = {
  season: number
  settings: SeasonSettings
  coaches: Coach[]
  rounds: Round[]
  lists: Record<string, ListEntry[]>
  /** This season's AFL club lists: the pool coaches draft and pick from. */
  players: { player: string; club: string }[]
  honourRoll: HonourRollEntry[]
  records: RecordScore[]
}
