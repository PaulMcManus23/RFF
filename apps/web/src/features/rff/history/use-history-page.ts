import { useSeason } from '@/lib/league/hooks'

export type Premierships = { name: string; count: number; width: string }
export type HonourRow = { key: string; year: number; winner: string; runnerUp: string }
export type RecordRow = { key: string; rank: number; score: number; coach: string; year: number; round: string }

/** The most high scores the page lists. */
const RECORDS_SHOWN = 15

/** History page: premierships per coach, the honour roll (newest first) and the highest scores. */
export function useHistoryPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return { ready: false as const, isLoading, error }

  const tally = new Map<string, number>()
  for (const h of season.honourRoll) tally.set(h.winner, (tally.get(h.winner) ?? 0) + 1)
  const counts = [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const most = counts[0]?.[1] ?? 1
  const premierships: Premierships[] = counts.map(([name, count]) => ({
    name,
    count,
    width: `${(count / most) * 100}%`,
  }))

  const roll: HonourRow[] = season.honourRoll
    .map((h, i) => ({ h, i }))
    .sort((a, b) => b.h.year - a.h.year || b.i - a.i)
    .map(({ h, i }) => ({ key: `${h.year}-${i}`, year: h.year, winner: h.winner, runnerUp: h.runnerUp ?? '—' }))

  const records: RecordRow[] = season.records.slice(0, RECORDS_SHOWN).map((r, i) => ({
    key: `${r.year}-${r.round}-${r.coach}-${i}`,
    rank: i + 1,
    score: r.score,
    coach: r.coach,
    year: r.year,
    round: r.round,
  }))

  // The league names its own grand final; take it from this season's when it has one.
  const grandFinal = season.rounds.find((r) => r.stage === 'grand')?.name ?? 'Grand final'
  const first = Math.min(...season.honourRoll.map((h) => h.year))

  return {
    ready: true as const,
    description: season.honourRoll.length ? `${grandFinal} winners since ${first}.` : 'No premiers recorded yet.',
    premierships,
    roll,
    records,
  }
}
