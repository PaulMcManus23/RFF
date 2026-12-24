import { useMemo, useState } from 'react'
import { useSeason } from '@/lib/league/hooks'
import { CLUBS } from '@/lib/rff/afl-import'
import { profileUrls } from '@/lib/rff/afl-profile'
import { playerKey, takenPlayers } from '@/lib/rff/list-rules'

export type PlayerStatus = 'available' | 'listed' | 'delisted'
type Filter = PlayerStatus | 'all'

export const PAGE_SIZE = 200

/** AFL players admin: the season's pool with who holds each player, filters and counts. */
export function usePlayersAdmin() {
  const query = useSeason()
  const [search, setSearch] = useState('')
  const [club, setClub] = useState('all')
  const [filter, setFilter] = useState<Filter>('all')
  const [importing, setImporting] = useState(false)
  const [loadingStats, setLoadingStats] = useState(false)
  const season = query.data

  const rows = useMemo(() => {
    if (!season) return []
    const taken = takenPlayers(season)
    const profileUrl = profileUrls(season)
    const coachName = (id: string) => season.coaches.find((c) => c.id === id)?.name ?? id
    return season.players.map((p) => {
      const t = taken.get(playerKey(p))
      const status: PlayerStatus = !t ? 'available' : t.entry.delisted ? 'delisted' : 'listed'
      const label = !t ? 'Available' : t.entry.delisted ? `Delisted by ${coachName(t.coachId)}` : coachName(t.coachId)
      return { key: playerKey(p), player: p.player, profileUrl: profileUrl(p), club: p.club, clubName: p.club ? (CLUBS[p.club] ?? p.club) : '', status, label }
    })
  }, [season])

  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const q = search.trim().toLowerCase()
  const matches = rows.filter(
    (r) => (filter === 'all' || r.status === filter) && (club === 'all' || r.club === club) && r.player.toLowerCase().includes(q)
  )
  const count = (s: PlayerStatus) => rows.filter((r) => r.status === s).length

  return {
    ready: true as const,
    season,
    description: `The ${season.season} pool coaches draft and pick up from. Each season has its own club lists.`,
    stats: [
      { title: 'In the pool', value: rows.length, detail: `${new Set(rows.map((r) => r.club)).size} clubs` },
      { title: 'On a list', value: count('listed'), detail: 'Drafted or picked up' },
      { title: 'Delisted', value: count('delisted'), detail: 'Out for the season' },
      { title: 'Available', value: count('available'), detail: 'Free to pick up' },
    ],
    filters: {
      search,
      setSearch,
      club,
      setClub,
      clubs: Object.keys(CLUBS),
      status: filter,
      setStatus: (v: string) => setFilter(v as Filter),
      statuses: [
        { value: 'all', label: 'Everyone' },
        { value: 'available', label: 'Available' },
        { value: 'listed', label: 'On a list' },
        { value: 'delisted', label: 'Delisted' },
      ],
      count: `${matches.length} players`,
    },
    rows: matches.slice(0, PAGE_SIZE),
    more: matches.length > PAGE_SIZE ? `Showing ${PAGE_SIZE} of ${matches.length}. Search to narrow it down.` : null,
    importing,
    openImport: () => setImporting(true),
    setImporting,
    loadingStats,
    openStats: () => setLoadingStats(true),
    setLoadingStats,
  }
}

export type PlayersAdminVm = Extract<ReturnType<typeof usePlayersAdmin>, { ready: true }>
