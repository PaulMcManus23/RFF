// What a coach has jotted on players for the draft: their wish list, in the order they'd like them,
// and a note and the positions each could fill. Those stay with a player once drafted, and can be put
// on a player who was never on the list (`wished: false`).
// Pure list handling; the API keeps it for the coach alone (C# Jottings.cs, lib/league/use-jottings.ts).
import { playerKey, takenPlayers, type PoolPlayer } from './list-rules'
import type { Season, SlotCode } from './types'

export type Wish = {
  player: string
  club: string | null
  note: string
  /** Where the coach thinks they could play: any number of starting positions. */
  positions: SlotCode[]
  /** A long shot the coach fancies. */
  smokie: boolean
  /** False for a player who only has a note or tags. */
  wished: boolean
  /** Place in the list, lowest first. Not whole: a move only changes the player moved. */
  rank: number
}

/** What's different about one player. The rest is left as it is, whichever device changed it. */
export type WishChange = Pick<Wish, 'player' | 'club'> &
  Partial<Omit<Wish, 'player' | 'club'>>

export const NOTE_LENGTH = 200

const same = (a: PoolPlayer, b: PoolPlayer) => playerKey(a) === playerKey(b)

const blank = (p: PoolPlayer): Wish => ({
  player: p.player,
  club: p.club,
  note: '',
  positions: [],
  smokie: false,
  wished: false,
  rank: 0,
})

const worthKeeping = (w: Wish) =>
  w.wished || w.smokie || w.note !== '' || w.positions.length > 0

const nextRank = (list: Wish[]) =>
  Math.floor(Math.max(0, ...list.map((w) => w.rank))) + 1

/** What the coach has kept on a player: nothing yet, unless they're in the list. */
export const jottingOn = (list: Wish[], p: PoolPlayer): Wish =>
  list.find((w) => same(w, p)) ?? blank(p)

/** What a wish list is narrowed to. Nothing chosen shows everyone. */
export type WishFilter = { positions: SlotCode[]; smokies: boolean }

/** Any of the positions will do, but a smokie filter narrows whatever they leave. */
export const matchesFilter = (w: Pick<Wish, 'positions' | 'smokie'>, { positions, smokies }: WishFilter) =>
  (!positions.length || w.positions.some((p) => positions.includes(p))) && (!smokies || w.smokie)

export const isWished = (list: Wish[], p: PoolPlayer) =>
  jottingOn(list, p).wished

/** The list after changes: in order, without players who have nothing left on them. */
export function applyWishChanges(list: Wish[], changes: WishChange[]): Wish[] {
  const next = new Map(list.map((w) => [playerKey(w), w]))
  for (const c of changes)
    next.set(playerKey(c), { ...(next.get(playerKey(c)) ?? blank(c)), ...c })
  return [...next.values()].filter(worthKeeping).sort((a, b) => a.rank - b.rank)
}

/** Two rounds of changes as one, a change to each player. The later one wins where both say something. */
export function mergeWishChanges(
  earlier: WishChange[],
  later: WishChange[]
): WishChange[] {
  const merged = new Map(earlier.map((c) => [playerKey(c), c]))
  for (const c of later)
    merged.set(playerKey(c), { ...merged.get(playerKey(c)), ...c })
  return [...merged.values()]
}

const change = (p: PoolPlayer, what: Omit<WishChange, 'player' | 'club'>) => [
  { player: p.player, club: p.club, ...what },
]

/** Adds a player at the bottom, or takes them off if they're on the list. */
export const toggleWish = (list: Wish[], p: PoolPlayer): WishChange[] =>
  isWished(list, p)
    ? change(p, { wished: false })
    : change(p, { wished: true, rank: nextRank(list) })

/** Moves a player to just before (or after) another one. */
export function moveWish(
  list: Wish[],
  p: PoolPlayer,
  target: PoolPlayer
): WishChange[] {
  const from = list.findIndex((w) => same(w, p))
  const to = list.findIndex((w) => same(w, target))
  if (from < 0 || to < 0 || from === to) return []
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  const before = next[to - 1]?.rank ?? next[to + 1].rank - 2
  const after = next[to + 1]?.rank ?? before + 2
  const rank = (before + after) / 2
  if (rank > before && rank < after) return change(p, { rank })
  // No room between them (two devices gave them the same place): number everyone again.
  return next.flatMap((w, i) => change(w, { rank: i + 1 }))
}

export const noteWish = (p: PoolPlayer, note: string) =>
  change(p, { note: note.slice(0, NOTE_LENGTH) })

/** Marks a player as a smokie, or no longer does. */
export const toggleSmokie = (list: Wish[], p: PoolPlayer) =>
  change(p, { smokie: !jottingOn(list, p).smokie })

/** Says a player could fill a position, or no longer says it. */
export function togglePosition(
  list: Wish[],
  p: PoolPlayer,
  position: SlotCode
): WishChange[] {
  const now = jottingOn(list, p).positions
  return change(p, {
    positions: now.includes(position)
      ? now.filter((x) => x !== position)
      : [...now, position],
  })
}

/** A wish as browsers kept it before the API did. */
export type LocalWish = PoolPlayer & {
  note?: string
  positions?: SlotCode[]
  smokie?: boolean
  wished?: boolean
}

/**
 * The changes that bring a browser's own list into the saved one. New players go at the bottom in
 * their order. For a player in both, the saved one stands and only its gaps are filled.
 */
export function adoptLocalWishes(
  saved: Wish[],
  local: LocalWish[]
): WishChange[] {
  let rank = nextRank(saved)
  return local.flatMap((l) => {
    const now = jottingOn(saved, l)
    const what: Omit<WishChange, 'player' | 'club'> = {}
    if (l.wished !== false && !now.wished) {
      what.wished = true
      what.rank = rank++
    }
    if (l.note && !now.note) what.note = l.note.slice(0, NOTE_LENGTH)
    if (l.positions?.length && !now.positions.length)
      what.positions = l.positions
    if (l.smokie && !now.smokie) what.smokie = true
    return Object.keys(what).length ? change(l, what) : []
  })
}

/** The wish list with who holds each player now (null: still available). */
export function wishAvailability(season: Season, list: Wish[]) {
  const taken = takenPlayers(season)
  return list
    .filter((w) => w.wished)
    .map((w) => ({
      ...w,
      takenBy: taken.get(playerKey(w))?.coachId ?? null,
    }))
}
