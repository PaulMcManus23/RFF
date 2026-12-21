import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Season } from '@/lib/rff/types'
import type { LeagueGateway } from './gateway'
import { useLeagueGateway } from './gateway-context'

export const CURRENT_SEASON = 2026
export const seasonKey = (year: number) => ['season', year] as const

export function useSeason(year = CURRENT_SEASON) {
  const gateway = useLeagueGateway()
  // The gateway is one instance for the app's lifetime, so it isn't part of the cache key.
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  return useQuery({ queryKey: seasonKey(year), queryFn: () => gateway.getSeason(year), staleTime: Infinity })
}

/**
 * Wraps one gateway write. On success the returned season replaces the cached one, so every
 * screen shows the change. Errors are left to the caller (view models turn them into messages).
 */
export function useLeagueCommand<TArgs>(run: (gateway: LeagueGateway, args: TArgs) => Promise<Season>) {
  const gateway = useLeagueGateway()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: TArgs) => run(gateway, args),
    onSuccess: (season) => qc.setQueryData(seasonKey(season.season), season),
  })
}
