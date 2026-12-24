// Links to players' profiles (career and season stats) on afl.com.au, by the AFL ids in the season's pool.
import { playerKey } from './list-rules'
import type { PoolPlayer, Season } from './types'

type Lookup = Pick<PoolPlayer, 'player' | 'club'>

/** A player's profile address, or undefined when their AFL id isn't known. */
export type ProfileUrl = (p: Lookup) => string | undefined

type IdOf = (p: Lookup) => number | undefined

const cache = new WeakMap<Season['players'], IdOf>()

/** Looks up AFL ids for a season's players. Worked out once per pool. */
export function aflIds({ players }: Pick<Season, 'players'>): IdOf {
  const known = cache.get(players)
  if (known) return known
  const byKey = new Map(players.map((p) => [playerKey(p), p]))
  const byName = new Map<string, PoolPlayer | null>()
  for (const p of players) byName.set(p.player, byName.has(p.player) ? null : p)
  // Teams from before a trade have the old club, so go by name when only one player has it.
  const idOf: IdOf = (p) => (byKey.get(playerKey(p)) ?? byName.get(p.player))?.aflId
  cache.set(players, idOf)
  return idOf
}

/** Looks up profiles for a season's players. */
export function profileUrls(season: Pick<Season, 'players'>): ProfileUrl {
  const idOf = aflIds(season)
  return (p) => {
    const id = idOf(p)
    return id === undefined ? undefined : `https://www.afl.com.au/players/${id}`
  }
}
