// A coach's wish list for the draft: players in the order they'd like them. Each can have a note and
// the positions they could fill. Those stay with a player once drafted, and can be put on a player
// who was never on the list (`wished: false`).
// Pure list handling; stores/wish-list-store.ts keeps it in the browser.
import { playerKey, takenPlayers, type PoolPlayer } from './list-rules'
import type { Season, SlotCode } from './types'

export type Wish = {
  player: string
  club: string | null
  note: string
  /** Where the coach thinks they could play: any number of starting positions. */
  positions?: SlotCode[]
  /** A long shot the coach fancies. */
  smokie?: boolean
  /** False for a player who only has a note or tags. */
  wished?: false
}

export const NOTE_LENGTH = 200

const same = (a: PoolPlayer, b: PoolPlayer) => playerKey(a) === playerKey(b)

/** What the coach has kept on a player: nothing yet, unless they're in the list. */
export const jottingOn = (list: Wish[], p: PoolPlayer): Wish =>
  list.find((w) => same(w, p)) ?? {
    player: p.player,
    club: p.club,
    note: '',
    wished: false,
  }

export const isWished = (list: Wish[], p: PoolPlayer) =>
  list.some((w) => same(w, p) && w.wished !== false)

/** Adds a player at the bottom, or takes them off if they're on the list. */
export function toggleWish(list: Wish[], p: PoolPlayer): Wish[] {
  const { wished: _, ...wish } = jottingOn(list, p)
  const others = list.filter((w) => !same(w, p))
  if (!isWished(list, p)) return [...others, wish]
  return wish.note || wish.positions?.length || wish.smokie
    ? [...others, { ...wish, wished: false }]
    : others
}

/** Moves a player to just before (or after) another one. */
export function moveWish(
  list: Wish[],
  p: PoolPlayer,
  target: PoolPlayer
): Wish[] {
  const from = list.findIndex((w) => same(w, p))
  const to = list.findIndex((w) => same(w, target))
  if (from < 0 || to < 0 || from === to) return list
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/** Changes what's kept on a player, on the wish list or not. */
const jot = (list: Wish[], p: PoolPlayer, change: Partial<Wish>): Wish[] => {
  const next = { ...jottingOn(list, p), ...change }
  return list.some((w) => same(w, p))
    ? list.map((w) => (same(w, p) ? next : w))
    : [...list, next]
}

export const noteWish = (list: Wish[], p: PoolPlayer, note: string) =>
  jot(list, p, { note: note.slice(0, NOTE_LENGTH) })

/** Marks a player as a smokie, or no longer does. */
export const toggleSmokie = (list: Wish[], p: PoolPlayer) =>
  jot(list, p, { smokie: !jottingOn(list, p).smokie })

/** Says a player could fill a position, or no longer says it. */
export function togglePosition(
  list: Wish[],
  p: PoolPlayer,
  position: SlotCode
): Wish[] {
  const now = jottingOn(list, p).positions ?? []
  return jot(list, p, {
    positions: now.includes(position)
      ? now.filter((x) => x !== position)
      : [...now, position],
  })
}

/** The wish list with who holds each player now (null: still available). */
export function wishAvailability(season: Season, list: Wish[]) {
  const taken = takenPlayers(season)
  return list
    .filter((w) => w.wished !== false)
    .map((w) => ({
      ...w,
      takenBy: taken.get(playerKey(w))?.coachId ?? null,
    }))
}
