// A coach's wish list for the draft: players in the order they'd like them, each with a note.
// Pure list handling; stores/wish-list-store.ts keeps it in the browser.
import { playerKey, takenPlayers, type PoolPlayer } from './list-rules'
import type { Season } from './types'

export type Wish = { player: string; club: string | null; note: string }

export const NOTE_LENGTH = 200

const same = (a: PoolPlayer, b: PoolPlayer) => playerKey(a) === playerKey(b)

export const isWished = (list: Wish[], p: PoolPlayer) =>
  list.some((w) => same(w, p))

/** Adds a player at the bottom, or takes them off if they're on the list. */
export const toggleWish = (list: Wish[], p: PoolPlayer): Wish[] =>
  isWished(list, p)
    ? list.filter((w) => !same(w, p))
    : [...list, { player: p.player, club: p.club, note: '' }]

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

export const noteWish = (list: Wish[], p: PoolPlayer, note: string): Wish[] =>
  list.map((w) => (same(w, p) ? { ...w, note: note.slice(0, NOTE_LENGTH) } : w))

/** The list with who holds each player now (null: still available). */
export function wishAvailability(season: Season, list: Wish[]) {
  const taken = takenPlayers(season)
  return list.map((w) => ({
    ...w,
    takenBy: taken.get(playerKey(w))?.coachId ?? null,
  }))
}
