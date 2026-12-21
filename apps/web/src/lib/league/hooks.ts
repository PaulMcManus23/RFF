import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLiveStore } from '@/stores/live-store'
import type { Season } from '@/lib/rff/types'
import type { LeagueGateway } from './gateway'
import { useLeagueGateway } from './gateway-context'

export const CURRENT_SEASON = 2026
export const seasonKey = (year: number) => ['season', year] as const

/** How often a page that needs to stay current (the draft) refetches when changes aren't live. */
export const POLL_MS = 5_000

type SeasonOptions = {
  /** Refetch on a timer while changes can't arrive live. */
  pollWhenNotLive?: boolean
}

export function useSeason(
  year = CURRENT_SEASON,
  { pollWhenNotLive = false }: SeasonOptions = {}
) {
  const gateway = useLeagueGateway()
  const live = useLiveStore((s) => s.status) === 'live'
  // The gateway is one instance for the app's lifetime, so it isn't part of the cache key.
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  return useQuery({
    queryKey: seasonKey(year),
    queryFn: () => gateway.getSeason(year),
    // Live updates (useLiveUpdates) refetch a season when it changes, so it never goes stale.
    staleTime: Infinity,
    refetchInterval: pollWhenNotLive && !live ? POLL_MS : false,
  })
}

/**
 * Keeps every open season current: when the gateway says a season changed, fetch it again.
 * Mounted once, in the signed-in layout.
 */
export function useLiveUpdates() {
  const gateway = useLeagueGateway()
  const qc = useQueryClient()
  const setStatus = useLiveStore((s) => s.setStatus)
  useEffect(
    () =>
      gateway.watch({
        status: setStatus,
        changed: (year) =>
          void qc.invalidateQueries({
            queryKey: year === undefined ? ['season'] : seasonKey(year),
          }),
      }),
    [gateway, qc, setStatus]
  )
}

/**
 * Wraps one gateway write. On success the returned season replaces the cached one, so every
 * screen shows the change. Errors are left to the caller (view models turn them into messages).
 */
export function useLeagueCommand<TArgs>(
  run: (gateway: LeagueGateway, args: TArgs) => Promise<Season>
) {
  const gateway = useLeagueGateway()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: TArgs) => run(gateway, args),
    onSuccess: (season) => qc.setQueryData(seasonKey(season.season), season),
  })
}
