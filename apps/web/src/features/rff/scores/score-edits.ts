// Scores typed but not saved yet. Each one remembers what it was typed over, so a save can tell
// whether someone else has changed that score since.
import { mergeStats } from '@/lib/rff/merges'
import type { ScoreEdit } from '@/lib/rff/season-commands'
import type { Slot } from '@/lib/rff/types'

export type Side = ScoreEdit['side']
export type Change = Pick<ScoreEdit, 'points' | 'stats' | 'dnp'>
type Edit = {
  /** The slot when the edit began. */
  seen: Pick<Slot, 'player' | 'club' | 'points' | 'stats'>
  change: Change
  /** A save was refused because someone else changed this score: saving again goes over theirs. */
  told?: boolean
}
/** Unsaved edits by `keyOf`. */
export type Edits = Record<string, Edit>

export const keyOf = (match: number, side: Side, slot: number) => `${match}-${side}-${slot}`
const placeOf = (key: string) => {
  const [match, side, slot] = key.split('-')
  return { match: Number(match), side: side as Side, slot: Number(slot) }
}

const isFor = (e: Edit, s: Slot | undefined) => !!s && e.seen.player === s.player && e.seen.club === s.club

/** A slot's edit. None if the team has changed and someone else is in the slot now. */
export const editOf = (edits: Edits, key: string, s: Slot): Edit | undefined => (key in edits && isFor(edits[key], s) ? edits[key] : undefined)

/** `edits` with `change` added to a slot's. */
export function withChange(edits: Edits, key: string, s: Slot, change: Change): Edits {
  const { player, club, points, stats } = s
  const cur = editOf(edits, key, s) ?? { seen: { player, club, points, stats }, change: {} }
  return { ...edits, [key]: { ...cur, change: { ...cur.change, ...change } } }
}

export function without(edits: Edits, key: string): Edits {
  const { [key]: _, ...rest } = edits
  return rest
}

/** The change as it lands on the slot now: stats someone else has entered since stay. */
export const landing = ({ seen, change }: Edit, s: Slot): Change =>
  change.stats ? { ...change, stats: mergeStats(seen.stats, change.stats, s.stats).stats } : change

/** Whether someone else has saved a different score here since the edit began. */
export function isBeaten({ seen, change }: Edit, s: Slot): boolean {
  if (change.stats) return mergeStats(seen.stats, change.stats, s.stats).clash
  return change.points !== undefined && s.points !== seen.points && s.points !== change.points
}

type LineupAt = (match: number, side: Side) => Slot[]

/** What to send: each edit names its player and the score it was typed over. */
export const toSend = (edits: Edits, lineupAt: LineupAt): ScoreEdit[] =>
  Object.entries(edits).map(([key, e]) => {
    const place = placeOf(key)
    const now = lineupAt(place.match, place.side)[place.slot]
    const { player, club, ...was } = e.seen
    return e.told && isFor(e, now)
      ? { ...place, player, club, was: { points: now.points, stats: now.stats }, ...landing(e, now) }
      : { ...place, player, club, was, ...e.change }
  })

/** After a refused save: edits follow their players, and those whose player has left the team go. */
export const afterRefusal = (edits: Edits, lineupAt: LineupAt): Edits =>
  Object.fromEntries(
    Object.entries(edits).flatMap(([key, e]) => {
      const { match, side, slot } = placeOf(key)
      const lineup = lineupAt(match, side)
      const at = isFor(e, lineup[slot]) ? slot : lineup.findIndex((s) => isFor(e, s))
      return at < 0 ? [] : [[keyOf(match, side, at), { ...e, told: true }]]
    })
  )
