// Turns a player's stats into fantasy points with a season's statPoints. Same rules as the API's
// Scoring/StatScoring.cs.
import { CommandError } from './command'
import type { ScoreEdit } from './season-commands'
import { isUnderWay } from './seasons'
import type { Position, ScoreEntry, SeasonSettings, SeasonStatus, Slot, SlotCode, Stat, StatLine, StatPoints } from './types'

export const STATS: Stat[] = ['goals', 'behinds', 'disposals', 'tackles', 'hitouts', 'marks']

export const statLabels: Record<Stat, { one: string; many: string; short: string }> = {
  goals: { one: 'goal', many: 'goals', short: 'G' },
  behinds: { one: 'behind', many: 'behinds', short: 'B' },
  disposals: { one: 'disposal', many: 'disposals', short: 'D' },
  tackles: { one: 'tackle', many: 'tackles', short: 'T' },
  hitouts: { one: 'hit-out', many: 'hit-outs', short: 'HO' },
  marks: { one: 'mark', many: 'marks', short: 'M' },
}

/** The points each stat was worth up to 2026. */
export const STANDARD_STAT_POINTS: StatPoints = {
  F: { goals: 6, behinds: 1 },
  M: { disposals: 1 },
  T: { tackles: 4 },
  R: { hitouts: 1, marks: 2 },
}

/** The position a slot plays: an emergency forward plays forward. */
export const positionOf = (slot: SlotCode): Position => slot.slice(-1) as Position

/** The stats that score at a position: the ones to ask for. */
export const countedStats = (settings: SeasonSettings, slot: SlotCode): Stat[] =>
  STATS.filter((s) => (settings.statPoints[positionOf(slot)]?.[s] ?? 0) !== 0)

export function statPointsFor(settings: SeasonSettings, slot: SlotCode, stats: StatLine): number {
  const worth = settings.statPoints[positionOf(slot)] ?? {}
  return STATS.reduce((sum, s) => sum + (stats[s] ?? 0) * (worth[s] ?? 0), 0)
}

/** "6 per goal, 1 per behind": what a position scores, for rules and legends. */
export function scoringRuleText(statPoints: StatPoints, pos: Position): string {
  const rule = STATS.filter((s) => statPoints[pos]?.[s]).map((s) => `${statPoints[pos][s]} per ${statLabels[s].one}`)
  return rule.length ? rule.join(', ') : 'Nothing scores'
}

/**
 * Whether a season's player scoring is fixed: once it's under way, what each stat is worth and how
 * scores are entered can't change, so every round is scored the same way.
 */
export const scoringFixed = (status: SeasonStatus) => isUnderWay(status)

const POSITIONS: Position[] = ['F', 'M', 'T', 'R']
const worth = (settings: SeasonSettings, pos: Position, stat: Stat) => settings.statPoints[pos]?.[stat] ?? 0

/** Every stat is worth the same at every position. One left out is worth nothing. */
export const sameWorth = (a: SeasonSettings, b: SeasonSettings) => POSITIONS.every((p) => STATS.every((s) => worth(a, p, s) === worth(b, p, s)))

/** Same scoring: the same entry and the same worth for every stat (a stat left out is 0). */
export const sameScoring = (a: SeasonSettings, b: SeasonSettings) =>
  a.scoreEntry === b.scoreEntry && sameWorth(a, b)

type ScoreEdits = Pick<ScoreEdit, 'points' | 'stats' | 'dnp'>

/** How one score edit lands on a slot, by the season's scoreEntry (strategy). */
export const scoreEntries: Record<ScoreEntry, (slot: Slot, edit: ScoreEdits, settings: SeasonSettings) => Slot> = {
  points: (slot, edit) => {
    if (edit.stats) throw new CommandError('This season takes points, not stats.')
    return 'points' in edit ? { ...slot, points: edit.points ?? null } : slot
  },
  stats: (slot, edit, settings) => {
    if (edit.points !== undefined && edit.points !== null)
      throw new CommandError('This season takes stats: points are worked out from them.')
    if (!edit.stats) {
      // A did-not-play ruling, or clearing the score.
      if (!('points' in edit)) return slot
      return withoutStats({ ...slot, points: null })
    }
    if (Object.values(edit.stats).some((v) => (v ?? 0) < 0))
      throw new CommandError(`${slot.player}'s stats can't be negative.`)
    // No stats at all clears the score; zeros are a game with nothing that scores.
    if (!Object.keys(edit.stats).length) return withoutStats({ ...slot, points: null })
    return { ...slot, stats: edit.stats, points: statPointsFor(settings, slot.pos, edit.stats) }
  },
}

const withoutStats = ({ stats: _, ...slot }: Slot): Slot => slot
