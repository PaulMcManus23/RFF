// Turns a player's stats into fantasy points with a season's statPoints. Same rules as the API's
// Scoring/StatScoring.cs.
import { CommandError } from './command'
import type { ScoreEdit } from './season-commands'
import type { Position, ScoreEntry, Season, SeasonSettings, Slot, SlotCode, Stat, StatLine, StatPoints } from './types'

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
 * Works out every stat-entered score again (after the points per stat change). Rounds with nothing
 * to change stay the same objects.
 */
export function rescore(season: Season, settings: SeasonSettings): { season: Season; changed: number } {
  let changed = 0
  const lineup = (slots: Slot[]) => {
    const next = slots.map((s) => {
      if (!s.stats) return s
      const points = statPointsFor(settings, s.pos, s.stats)
      if (points === s.points) return s
      changed++
      return { ...s, points }
    })
    return next.every((s, i) => s === slots[i]) ? slots : next
  }
  const rounds = season.rounds.map((r) => {
    const matches = r.matches.map((m) => {
      const homeLineup = lineup(m.homeLineup)
      const awayLineup = lineup(m.awayLineup)
      return homeLineup === m.homeLineup && awayLineup === m.awayLineup ? m : { ...m, homeLineup, awayLineup }
    })
    return matches.every((m, i) => m === r.matches[i]) ? r : { ...r, matches }
  })
  return changed ? { season: { ...season, rounds }, changed } : { season, changed }
}

type ScoreEdits = Omit<ScoreEdit, 'match' | 'side' | 'slot'>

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
