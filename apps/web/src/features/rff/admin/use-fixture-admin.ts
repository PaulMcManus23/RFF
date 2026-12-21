import { useState } from 'react'
import { toast } from 'sonner'
import { useLeagueCommand, useSeason } from '@/lib/league/hooks'
import { CommandError } from '@/lib/rff/command'
import { coachName } from '@/lib/rff/compute'
import { finalsFormat } from '@/lib/rff/finals'
import { defaultFinalName, fixtureSummary, MAX_ROUNDS, nextFinalsStage, unfinishedRound } from '@/lib/rff/fixture'
import { isUnderWay } from '@/lib/rff/seasons'
import type { Season, Stage } from '@/lib/rff/types'

/** What a brand-new fixture defaults to: the 21 rounds the league has always played. */
export const DEFAULT_ROUNDS = 21

const report = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Something went wrong.')

/** The finals week to schedule next, or why there isn't one yet. */
function nextFinal(season: Season): { stage: Stage | null; blocked: string | null } {
  let stage: Stage | null
  try {
    stage = nextFinalsStage(season)
  } catch (e) {
    return { stage: null, blocked: e instanceof CommandError ? e.message : 'This finals format isn\u2019t available.' }
  }
  if (!stage) return { stage: null, blocked: 'Every finals week is scheduled.' }
  if (!isUnderWay(season.status) || season.status === 'complete')
    return { stage, blocked: season.status === 'complete' ? `${season.season} is complete.` : 'Finals follow the regular season.' }
  if (!season.rounds.some((r) => r.stage === 'regular')) return { stage, blocked: 'Make the fixture first.' }
  const unfinished = unfinishedRound(season)
  if (unfinished) return { stage, blocked: `Waiting on ${unfinished.name}: every game needs a result.` }
  try {
    finalsFormat(season.settings.finalsFormat).pairings(season, stage)
  } catch (e) {
    return { stage, blocked: e instanceof Error ? e.message : 'Waiting on results.' }
  }
  return { stage, blocked: null }
}

/** Fixture admin: make the regular-season draw before the season starts, then schedule each finals week. */
export function useFixtureAdmin() {
  const query = useSeason()
  const [rounds, setRounds] = useState<number | null>(null)
  const [finalName, setFinalName] = useState<string | null>(null)
  const make = useLeagueCommand((g, a: { year: number; rounds: number }) => g.makeFixture(a.year, a.rounds))
  const schedule = useLeagueCommand((g, a: { year: number; name: string }) => g.scheduleFinals(a.year, a.name))
  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const year = season.season
  const regular = season.rounds.filter((r) => r.stage === 'regular')
  const finals = season.rounds.filter((r) => r.stage !== 'regular')
  const count = rounds ?? (regular.length || DEFAULT_ROUNDS)
  const coaches = season.coaches.length
  const fixed = isUnderWay(season.status)
  const evenCoaches = coaches >= 2 && coaches % 2 === 0
  const next = nextFinal(season)
  const name = finalName ?? (next.stage ? defaultFinalName(next.stage) : '')
  const games = (r: Season['rounds'][number]) =>
    r.matches.map((m, i) => ({ key: i, label: `${coachName(season, m.home)} v ${coachName(season, m.away)}` }))

  return {
    ready: true as const,
    description: regular.length
      ? `${year}: ${regular.length} rounds for ${coaches} coaches, then the finals.`
      : `${year} has no fixture yet. Make it before the season starts.`,
    regular: {
      rounds: count,
      setRounds: (n: number) => setRounds(Math.max(1, Math.min(MAX_ROUNDS, Math.round(n) || 1))),
      max: MAX_ROUNDS,
      summary: fixtureSummary(coaches, count),
      fixed,
      help: fixed
        ? `Fixed: ${year} has started, and teams and scores belong to its rounds.`
        : regular.length
          ? 'Remaking the fixture replaces the draw, and any teams already named for it.'
          : 'Everyone plays everyone in turn. You can remake it until the season starts.',
      canMake: !fixed && evenCoaches && !make.isPending,
      makeLabel: regular.length ? 'Remake fixture' : 'Make fixture',
      make: async () => {
        try {
          await make.mutateAsync({ year, rounds: count })
          setRounds(null)
          toast.success(`${year} fixture made: ${count} rounds.`)
        } catch (e) {
          report(e)
        }
      },
    },
    finals: {
      stageLabel: next.stage ? `Next: ${defaultFinalName(next.stage)}` : 'Finals',
      name,
      setName: setFinalName,
      showName: next.stage !== null,
      blocked: next.blocked,
      help: 'Each week is scheduled once the ladder, or the week before, settles who plays. The first one starts the finals.',
      canSchedule: next.stage !== null && next.blocked === null && name.trim().length > 0 && !schedule.isPending,
      scheduleLabel: next.stage ? `Schedule ${name.trim() || defaultFinalName(next.stage)}` : 'Schedule',
      schedule: async () => {
        try {
          await schedule.mutateAsync({ year, name })
          setFinalName(null)
          toast.success(`${name.trim()} scheduled.`)
        } catch (e) {
          report(e)
        }
      },
      weeks: finals.map((r) => ({ key: r.round, title: r.name, games: games(r) })),
    },
    draw: regular.map((r) => ({ key: r.round, title: r.name, games: games(r) })),
  }
}

export type FixtureAdminVm = Extract<ReturnType<typeof useFixtureAdmin>, { ready: true }>
