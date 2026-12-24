// How AFL players have gone, in fantasy points at each position. The API adds up the stats
// (PlayerForm.cs); a season's own stat points turn them into points here.
import { statPointsFor } from './stat-scoring'
import type { Position, SeasonSettings, StatLine } from './types'

export const POSITIONS: Position[] = ['F', 'M', 'T', 'R']

export type FormLine = {
  aflId: number
  games: number
  total: StatLine
  /** Their last 5 games, or fewer if they've played fewer. */
  recentGames: number
  recent: StatLine
  /** The year before, when it's stored and they played in it. */
  before?: { games: number; total: StatLine }
}

export type PlayerForm = {
  /** The AFL season the stats are from: last year's until this one's first round is loaded. */
  year: number
  /** Rounds stored: 0 when nothing has been loaded. */
  rounds: number
  players: FormLine[]
}

/** A player's season. A round without stats is one they didn't play; one where they played twice comes up twice. */
export type PlayerSeason = { year: number; rounds: { round: number; stats?: StatLine }[] }

export type Trend = 'up' | 'down' | null
type PerPosition<T> = Record<Position, T>
export type Figures = { games: number; average: PerPosition<number>; recent: PerPosition<number>; before?: { games: number; average: PerPosition<number> } }

const perPosition = <T,>(of: (pos: Position) => T): PerPosition<T> => ({ F: of('F'), M: of('M'), T: of('T'), R: of('R') })

/** Points a game at every position, by AFL id. Only games played count. */
export const figuresOf = (form: PlayerForm, settings: SeasonSettings) =>
  new Map(
    form.players.map((p): [number, Figures] => [
      p.aflId,
      {
        games: p.games,
        average: perPosition((pos) => statPointsFor(settings, pos, p.total) / p.games),
        recent: perPosition((pos) => statPointsFor(settings, pos, p.recent) / p.recentGames),
        ...(p.before && {
          before: { games: p.before.games, average: perPosition((pos) => statPointsFor(settings, pos, p.before!.total) / p.before!.games) },
        }),
      },
    ])
  )

/** How far recent games must be from the season's average to call it a trend. */
const TREND_POINTS = 3

export function trendOf(figures: Figures, pos: Position): Trend {
  const change = figures.recent[pos] - figures.average[pos]
  return change >= TREND_POINTS ? 'up' : change <= -TREND_POINTS ? 'down' : null
}

/**
 * The fewest games to be ranked. A coach's own choice, but never more than have been played (so a
 * choice made before the season still ranks someone in round 2). Otherwise 10, or half the rounds early on.
 */
export const minimumGames = (rounds: number, chosen: number | null) =>
  Math.max(1, chosen === null ? Math.min(10, Math.ceil(rounds / 2)) : Math.min(chosen, rounds))

/** Where everyone with enough games ranks at each position. Equal averages share a rank. */
export function ranksOf(figures: Map<number, Figures>, minimum: number) {
  const enough = [...figures].filter(([, f]) => f.games >= minimum)
  return {
    of: enough.length,
    rank: perPosition((pos) => {
      const sorted = [...enough].sort((a, b) => b[1].average[pos] - a[1].average[pos])
      const ranks = new Map<number, number>()
      sorted.forEach(([id, f], i) => {
        const above = sorted[i - 1]
        ranks.set(id, above && above[1].average[pos] === f.average[pos] ? ranks.get(above[0])! : i + 1)
      })
      return ranks
    }),
  }
}

/** Best first at a position: players with enough games, then those with fewer, then those with none. */
export function byForm(pos: Position, minimum: number) {
  const group = (f: Figures | undefined) => (!f ? 2 : f.games < minimum ? 1 : 0)
  return (a: Figures | undefined, b: Figures | undefined) =>
    group(a) - group(b) || (b?.average[pos] ?? 0) - (a?.average[pos] ?? 0)
}
