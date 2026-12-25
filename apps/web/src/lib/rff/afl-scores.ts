// What the AFL's stats say about the players named in a league round, for filling in scores and
// checking them. Only a coach's save changes a score (saveScores).
import { aflIds } from './afl-profile'
import type { PlayerGame, RoundStats } from './player-stats'
import type { ScoreEdit } from './season-commands'
import { countedStats, statPointsFor } from './stat-scoring'
import type { Season, Slot, StatLine } from './types'

export type AflScore =
  | { kind: 'played'; stats: StatLine; points: number }
  | { kind: 'absent' }
  /** Their club hasn't finished a match this round. */
  | { kind: 'waiting' }
  /** Someone has to enter it: no AFL id, two games in the round, or a slot with no position to score. */
  | { kind: 'manual'; why: 'unlinked' | 'twice' | 'any-position' }

export type AflScoreOf = (slot: Slot) => AflScore

/** Looks up what the AFL has for each slot of a round. */
export function aflScores(season: Season, { round, games }: RoundStats): AflScoreOf {
  const idOf = aflIds(season)
  const byPlayer = new Map<number, PlayerGame[]>()
  for (const g of games) byPlayer.set(g.aflId, [...(byPlayer.get(g.aflId) ?? []), g])
  const clubsDone = new Set(games.map((g) => g.club))
  const allOver = round.loaded >= round.matches

  return (slot) => {
    if (slot.pos === 'EA') return { kind: 'manual', why: 'any-position' }
    const id = idOf({ player: slot.player, club: slot.club ?? '' })
    if (id === undefined) return { kind: 'manual', why: 'unlinked' }
    const [game, second] = byPlayer.get(id) ?? []
    if (second) return { kind: 'manual', why: 'twice' }
    if (!game) return { kind: allOver || clubsDone.has(slot.club ?? '') ? 'absent' : 'waiting' }
    const stats = Object.fromEntries(countedStats(season.settings, slot.pos).map((s) => [s, game[s]])) as StatLine
    return { kind: 'played', stats, points: statPointsFor(season.settings, slot.pos, stats) }
  }
}

/** The edit that makes a slot say what the AFL does, or null when that's not known. */
export function aflEdit(season: Season, afl: AflScore): Pick<ScoreEdit, 'points' | 'stats'> | null {
  const takesStats = season.settings.scoreEntry === 'stats'
  if (afl.kind === 'played') return takesStats ? { stats: afl.stats } : { points: afl.points }
  if (afl.kind === 'absent') return takesStats ? { stats: {} } : { points: null }
  return null
}

/** How a slot compares: the same, still blank, or different. Null when there's nothing to compare. */
export function compareWithAfl(season: Season, slot: Slot, afl: AflScore): 'same' | 'blank' | 'different' | null {
  if (slot.dnp || afl.kind === 'waiting' || afl.kind === 'manual') return null
  if (afl.kind === 'absent') return slot.points === null ? 'same' : 'different'
  if (slot.points === null) return 'blank'
  const sameStats =
    !slot.stats || countedStats(season.settings, slot.pos).every((s) => (slot.stats?.[s] ?? 0) === (afl.stats[s] ?? 0))
  return slot.points === afl.points && sameStats ? 'same' : 'different'
}
