import { useMemo } from 'react'
import { useFormStore } from '@/stores/form-store'
import { useFormData } from '@/lib/league/hooks'
import { aflIds } from '@/lib/rff/afl-profile'
import { byForm, figuresOf, minimumGames, type Figures } from '@/lib/rff/player-form'
import type { PoolPlayer, Position, Season } from '@/lib/rff/types'

type Player = Pick<PoolPlayer, 'player' | 'club'>

/**
 * Players' points a game at a season's scoring, and the fewest games this coach ranks a player on.
 * Until the season has a round loaded they're last year's, unless only this season's will do.
 */
export function useFigures(season: Season | undefined, { thisSeasonOnly = false } = {}) {
  const { data: found, error } = useFormData(season?.season)
  const data = thisSeasonOnly && found?.year !== season?.season ? undefined : found
  const chosen = useFormStore((s) => s.minimum)
  const settings = season?.settings
  const figures = useMemo(() => (data && settings ? figuresOf(data, settings) : null), [data, settings])
  const minimum = minimumGames(data?.rounds ?? 0, chosen)
  const idOf = season && aflIds(season)
  const figuresFor = (p: Player): Figures | undefined => figures?.get(idOf?.({ player: p.player, club: p.club ?? '' }) ?? -1)

  return {
    error,
    /** The year the stats are from. Null without any. */
    year: data?.rounds ? data.year : null,
    /** How many rounds of it are loaded. */
    rounds: data?.rounds ?? 0,
    figures,
    minimum,
    figuresFor,
    /** Best first at a position; the order given without stats. */
    bestFirst: <T extends Player>(players: T[], pos: Position): T[] => {
      if (!data?.rounds) return players
      const compare = byForm(pos, minimum)
      return players
        .map((p) => ({ p, f: figuresFor(p) }))
        .sort((a, b) => compare(a.f, b.f))
        .map(({ p }) => p)
    },
  }
}
