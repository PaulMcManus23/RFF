import { useMemo, useState } from 'react'
import { profileUrls } from '@/lib/rff/afl-profile'
import { availablePlayers } from '@/lib/rff/list-rules'
import { byLastName } from '@/lib/rff/player-name'
import { usePlayerForm } from '../form/use-player-form'
import type { Season } from '@/lib/rff/types'

export const PAGE_SIZE = 200

/** Search, club filter and form over players nobody holds, by last name unless sorted by form. */
export function useAvailablePlayers(season: Season) {
  const [query, setQuery] = useState('')
  const [club, setClub] = useState('all')
  const form = usePlayerForm(season)
  const pool = useMemo(() => availablePlayers(season).sort(byLastName), [season])
  const clubs = useMemo(() => [...new Set(season.players.flatMap((p) => (p.club ? [p.club] : [])))].sort(), [season])
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return pool.filter((p) => (club === 'all' || p.club === club) && p.player.toLowerCase().includes(q))
  }, [pool, club, query])
  const ordered = form.sorted(matches)
  return {
    form,
    total: pool.length,
    clubs,
    profileUrl: profileUrls(season),
    query,
    setQuery,
    club,
    setClub,
    shown: ordered.slice(0, PAGE_SIZE),
    hidden: Math.max(0, matches.length - PAGE_SIZE),
  }
}
