import { useEffect } from 'react'
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLiveStore } from '@/stores/live-store'
import type { RoundStats, StatRound } from '@/lib/rff/player-stats'
import type { PlannedPosition } from '@/lib/rff/planned-positions'
import type { Season } from '@/lib/rff/types'
import type { LeagueGateway } from './gateway'
import { useLeagueGateway } from './gateway-context'
import { SEASONS_KEY, useSeasonYear } from './season-scope'

export const seasonKey = (year: number) => ['season', year] as const

const visitsKey = (year: number) => ['visits', year] as const

export const PEOPLE_KEY = ['people'] as const

/** How often a page that needs to stay current (the draft) refetches when changes aren't live. */
export const POLL_MS = 5_000

type SeasonOptions = {
  /** Refetch on a timer while changes can't arrive live. */
  pollWhenNotLive?: boolean
}

export type SeasonQuery = {
  data: Season | undefined
  isLoading: boolean
  error: Error | null
}

/** A season: the one given, else the one being shown (see useSeasonYear). */
export function useSeason(
  year?: number,
  { pollWhenNotLive = false }: SeasonOptions = {}
): SeasonQuery {
  const gateway = useLeagueGateway()
  const live = useLiveStore((s) => s.status) === 'live'
  const shown = useSeasonYear()
  const y = year ?? shown.year
  // The gateway is one instance for the app's lifetime, so it isn't part of the cache key.
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  const query = useQuery({
    queryKey: seasonKey(y ?? 0),
    queryFn: y === undefined ? skipToken : () => gateway.getSeason(y),
    // Live updates (useLiveUpdates) refetch a season when it changes, so it never goes stale.
    staleTime: Infinity,
    refetchInterval: pollWhenNotLive && !live ? POLL_MS : false,
  })
  const waitingForList = year === undefined
  return {
    data: query.data,
    isLoading: query.isLoading || (waitingForList && shown.isLoading),
    error: query.error ?? (waitingForList ? shown.error : null),
  }
}

/** Who has opened the app, for a season's admins. Undefined until it's known (or if they may not see it). */
export function useVisits(year: number | undefined) {
  const gateway = useLeagueGateway()
  const qc = useQueryClient()
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  const query = useQuery({
    queryKey: visitsKey(year ?? 0),
    queryFn: year === undefined ? skipToken : () => gateway.getVisits(year),
  })
  return {
    data: query.data,
    /** Fetch again: linking a sign-in moves its visits to the coach. */
    refresh: () => qc.invalidateQueries({ queryKey: ['visits'] }),
  }
}

/**
 * Where the signed-in coach plans to play their players, and saving it. Cached for each coach, so
 * someone else signing in on this browser never sees it.
 */
export function usePlannedPositions(year: number | undefined, coachId: string | null) {
  const gateway = useLeagueGateway()
  const qc = useQueryClient()
  const queryKey = ['plan', year ?? 0, coachId]
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- one gateway per app
  const query = useQuery({
    queryKey,
    queryFn: year === undefined || !coachId ? skipToken : () => gateway.getPlan(year),
  })
  const save = useMutation({
    mutationFn: (plan: PlannedPosition) => gateway.savePlan(year!, plan),
    onSuccess: (plan) => qc.setQueryData(queryKey, plan),
  })
  return { data: query.data, error: query.error, save }
}

/** Everyone who has coached in the league (for adding a former coach back). Undefined until known. */
export function usePeople() {
  const gateway = useLeagueGateway()
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- one gateway per app
  const query = useQuery({ queryKey: PEOPLE_KEY, queryFn: () => gateway.listPeople() })
  return { data: query.data, isLoading: query.isLoading }
}

/** Fetches the AFL's own club lists for a season, for an admin to preview before importing. */
export function useFetchAflPlayers(year: number) {
  const gateway = useLeagueGateway()
  return useMutation({ mutationFn: () => gateway.fetchAflPlayers(year) })
}

const FORM_KEY = ['player-form'] as const

/** How every AFL player has gone. It only changes when someone loads stats. */
export function useFormData(year: number) {
  const gateway = useLeagueGateway()
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- one gateway per app
  const query = useQuery({ queryKey: [...FORM_KEY, year], queryFn: () => gateway.getPlayerForm(year), staleTime: 5 * 60_000 })
  return { data: query.data, error: query.error }
}

/** One player's season, round by round. Not asked for without their AFL id. */
export function usePlayerSeason(year: number, aflId: number | undefined) {
  const gateway = useLeagueGateway()
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- one gateway per app
  const query = useQuery({
    queryKey: [...FORM_KEY, year, aflId ?? 0],
    queryFn: aflId === undefined ? skipToken : () => gateway.getPlayerSeason(year, aflId),
  })
  return { data: query.data, error: query.error }
}

/** Fetches an AFL round's latest stats and reads them back, for entering or checking scores. */
export function useFetchRoundStats(year: number) {
  const gateway = useLeagueGateway()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (aflRound: number): Promise<RoundStats> => {
      const round = await gateway.loadStats(year, aflRound)
      return { round, games: await gateway.getRoundGames(year, aflRound) }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['stat-rounds', year] })
      void qc.invalidateQueries({ queryKey: FORM_KEY })
    },
  })
}

/** The AFL's rounds and which have player stats stored, and loading one. */
export function useStatRounds(year: number) {
  const gateway = useLeagueGateway()
  const qc = useQueryClient()
  const queryKey = ['stat-rounds', year]
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- one gateway per app
  const query = useQuery({ queryKey, queryFn: () => gateway.getStatRounds(year) })
  const load = useMutation({
    mutationFn: (round: number) => gateway.loadStats(year, round),
    onSuccess: (loaded) => {
      qc.setQueryData<StatRound[]>(queryKey, (all) => all?.map((r) => (r.round === loaded.round ? loaded : r)))
      void qc.invalidateQueries({ queryKey: FORM_KEY })
    },
  })
  return { data: query.data, isLoading: query.isLoading, error: query.error, load }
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
        changed: (year) => {
          void qc.invalidateQueries({
            queryKey: year === undefined ? ['season'] : seasonKey(year),
          })
          // A season may have moved on (drafting to in-season), or a new one appeared.
          void qc.invalidateQueries({ queryKey: SEASONS_KEY })
          void qc.invalidateQueries({ queryKey: PEOPLE_KEY })
        },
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
    onSuccess: (season) => {
      const before = qc.getQueryData<Season>(seasonKey(season.season))
      qc.setQueryData(seasonKey(season.season), season)
      // The season switcher lists statuses (and the current season depends on them).
      if (before?.status !== season.status)
        void qc.invalidateQueries({ queryKey: SEASONS_KEY })
      // Coaches added, renamed or brought back change who the league's people are.
      if (before?.coaches !== season.coaches) void qc.invalidateQueries({ queryKey: PEOPLE_KEY })
    },
  })
}
