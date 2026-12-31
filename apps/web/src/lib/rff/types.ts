export type Position = 'F' | 'M' | 'T' | 'R'
/** EA is an emergency for any position (the 2020 rules had two). */
export type SlotCode = Position | 'EF' | 'EM' | 'ET' | 'ER' | 'EA'

/** A stat a player records in a game. Each season sets what one is worth at each position. */
export type Stat = 'goals' | 'behinds' | 'disposals' | 'tackles' | 'hitouts' | 'marks'

/** Some of a player's stats (or what each stat is worth). A stat left out is nothing. */
export type StatLine = Partial<Record<Stat, number>>

/** What each stat is worth at each position. */
export type StatPoints = Record<Position, StatLine>

/**
 * How scores are entered for a season.
 * - points: each player's fantasy points (seasons kept in a workbook)
 * - stats: each player's stats; points come from the season's statPoints
 */
export type ScoreEntry = 'points' | 'stats'

export type Slot = {
  pos: SlotCode
  player: string
  club: string | null
  /** Points scored; null when the player did not play or has no score yet. */
  points: number | null
  /** Admin ruling: treat as not played even if a score is recorded. */
  dnp?: boolean
  note?: string
  /** The player's stats, when the season enters stats (points are worked out from them). */
  stats?: StatLine
}

export type Match = {
  home: string
  /** Null for a bye: an odd number of coaches leaves one without an opponent. */
  away: string | null
  homeLineup: Slot[]
  awayLineup: Slot[]
}

/**
 * How a named team scores each week.
 * - emergencies: an emergency only comes in for a starter who didn't play
 * - best-of: at each position the highest scores count, emergency included
 */
export type TeamScoring = 'emergencies' | 'best-of'

export type Stage = 'regular' | 'finals1' | 'finals2' | 'prelim' | 'grand'

export type Round = {
  round: number
  stage: Stage
  name: string
  matches: Match[]
  /** The AFL round it's played in. Left out, it's the same number as the round. */
  aflRound?: number
  /** When teams lock (ISO time): the first bounce of the AFL round. Left out, teams stay open until scores go in. */
  locksAt?: string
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
  isAdmin?: boolean
  /** Sign-in identity linked by an admin (OAuth email). Lives in Azure only, never in git. */
  email?: string
}

export type ListEntry = {
  /** '1'–'20' for draft picks, 'D1'… for in-season changes. */
  pick: string
  player: string
  club: string | null
  change: boolean
  /** Delisted ("dead"): off the coach's list for good and not available to anyone else. */
  delisted?: boolean
  /** For a change pick, the player it replaced (when known; old workbooks don't say). */
  replaces?: string
  /** Round the change counts from (when known). */
  fromRound?: number
}

export type AuditEntry = {
  /** ISO timestamp. */
  at: string
  by: string
  action: 'list-change' | 'lineup' | 'score' | 'ruling' | 'settings' | 'coaches' | 'players' | 'round-lock' | 'draft' | 'fixture'
  detail: string
}

export type SeasonStatus = 'setup' | 'drafting' | 'in-season' | 'finals' | 'complete'

export type SeasonSettings = {
  entryFee: number
  sowAmount: number
  prizeSplit: number[]
  pointsWin: number
  pointsDraw: number
  pointsBye: number
  finalsFormat: 'top4' | 'top5' | 'top6'
  /** How a drawn final is decided. */
  drawnFinal: 'higher-seed' | 'points-for'
  draftRounds: number
  teamScoring: TeamScoring
  changesAllowed: number
  slots: SlotCode[]
  scoreEntry: ScoreEntry
  statPoints: StatPoints
}

/** A player in the season's AFL pool. */
export type PoolPlayer = {
  player: string
  club: string | null
  /** The AFL's id for the player, when known: the number in their afl.com.au profile's address. */
  aflId?: number
}

/** AFL clubs with a bye, by AFL round. Rounds where every club plays aren't in it. */
export type AflByes = Record<number, string[]>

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
  status: SeasonStatus
  /** Rounds an admin has locked: scores can no longer be edited. */
  lockedRounds: number[]
  settings: SeasonSettings
  coaches: Coach[]
  /** An admin has set or drawn the draft order. Until then coaches' positions are only the order they were added in. */
  draftOrderSet?: boolean
  rounds: Round[]
  lists: Record<string, ListEntry[]>
  /** This season's AFL club lists: the pool coaches draft and pick from. */
  players: PoolPlayer[]
  /** Not there until an admin fetches them from the AFL. */
  aflByes?: AflByes
  honourRoll: HonourRollEntry[]
  records: RecordScore[]
  audit: AuditEntry[]
}
