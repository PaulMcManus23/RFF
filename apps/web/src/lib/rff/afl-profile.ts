// Links to players' profiles (career and season stats) on afl.com.au, by the AFL ids in the season's pool.
import { playerKey } from './list-rules'
import type { PoolPlayer, Season } from './types'

/** A player's profile address, or undefined when their AFL id isn't known. */
export type ProfileUrl = (p: Pick<PoolPlayer, 'player' | 'club'>) => string | undefined

const cache = new WeakMap<Season['players'], ProfileUrl>()

/** Looks up profiles for a season's players. Worked out once per pool. */
export function profileUrls({ players }: Pick<Season, 'players'>): ProfileUrl {
  const known = cache.get(players)
  if (known) return known
  const byKey = new Map(players.map((p) => [playerKey(p), p]))
  const byName = new Map<string, PoolPlayer | null>()
  for (const p of players) byName.set(p.player, byName.has(p.player) ? null : p)
  const urlOf: ProfileUrl = (p) => {
    // Teams from before a trade have the old club, so go by name when only one player has it.
    const id = (byKey.get(playerKey(p)) ?? byName.get(p.player))?.aflId
    return id === undefined ? undefined : `https://www.afl.com.au/players/${id}`
  }
  cache.set(players, urlOf)
  return urlOf
}
