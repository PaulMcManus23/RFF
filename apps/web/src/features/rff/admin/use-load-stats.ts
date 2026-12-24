import { useState } from 'react'
import { toast } from 'sonner'
import { useStatRounds } from '@/lib/league/hooks'
import { useNow } from '@/lib/league/use-now'
import { roundsToLoad, type StatRound } from '@/lib/rff/player-stats'
import { whenLabel } from '../format'

function statusOf(r: StatRound, now: Date) {
  if (!r.finished) return 'Not played yet'
  if (!r.loaded) return `${r.finished} of ${r.matches} matches finished`
  const when = r.fetchedAt ? `, ${whenLabel(r.fetchedAt, now)}` : ''
  return `${r.loaded} of ${r.matches} matches loaded${when}`
}

/** Load player stats dialog: the AFL's rounds, which are stored, and loading the rest one at a time. */
export function useLoadStats(year: number) {
  const { data, isLoading, error, load } = useStatRounds(year)
  const now = useNow()
  const [progress, setProgress] = useState<{ round: number; label: string } | null>(null)

  if (!data) return { ready: false as const, isLoading, error: error?.message ?? null }

  const run = async (rounds: StatRound[]) => {
    let done = 0
    try {
      for (const r of rounds) {
        setProgress({ round: r.round, label: rounds.length > 1 ? `Loading ${r.name} (${done + 1} of ${rounds.length})` : `Loading ${r.name}` })
        await load.mutateAsync(r.round)
        done++
      }
      toast.success(rounds.length === 1 ? `${rounds[0].name} stats loaded.` : `Stats loaded for ${done} rounds.`)
    } catch (e) {
      const reason = e instanceof Error ? e.message : 'Could not load the stats.'
      toast.error(done ? `${done} of ${rounds.length} rounds loaded, then: ${reason}` : reason)
    } finally {
      setProgress(null)
    }
  }

  const waiting = roundsToLoad(data)
  return {
    ready: true as const,
    rows: data.map((r) => ({
      key: r.round,
      name: r.name,
      status: statusOf(r, now),
      complete: r.finished > 0 && r.loaded >= r.finished,
      action: !r.finished ? null : r.loaded ? 'Load again' : 'Load',
      load: () => run([r]),
      loading: progress?.round === r.round,
    })),
    busy: progress !== null,
    loadAll: () => run(waiting),
    canLoadAll: waiting.length > 0 && progress === null,
    loadAllLabel: progress?.label ?? (waiting.length ? `Load ${waiting.length} ${waiting.length === 1 ? 'round' : 'rounds'}` : 'All loaded'),
  }
}
