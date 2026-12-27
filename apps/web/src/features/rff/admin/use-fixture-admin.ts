import { useState } from 'react'
import { toast } from 'sonner'
import { useLeagueCommand, useSeason } from '@/lib/league/hooks'
import { CLUBS } from '@/lib/rff/afl-import'
import { CommandError } from '@/lib/rff/command'
import { matchLabel } from '@/lib/rff/compute'
import { finalsFormat } from '@/lib/rff/finals'
import { aflRoundOf } from '@/lib/rff/afl-rounds'
import { defaultFinalName, fixtureFixed, fixtureSummary, type Lockout, MAX_ROUNDS, nextFinalsStage, unfinishedRound } from '@/lib/rff/fixture'
import { isUnderWay } from '@/lib/rff/seasons'
import type { Round, Season, Stage } from '@/lib/rff/types'
import { listOf } from '../format'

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

const pad = (n: number) => String(n).padStart(2, '0')

/** An ISO time as a datetime-local input shows it: the admin's own time zone, to the minute. */
export function toLocalInput(iso: string | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** A datetime-local value (the admin's own time zone) as an ISO time; empty clears it. */
export const fromLocalInput = (value: string): string | null => (value ? new Date(value).toISOString() : null)


type RoundTimes = { aflRound: number; locksAt: string }

/**
 * Fills each empty lockout with the one before it plus a week, starting from the first round that
 * has one. AFL rounds don't all start on the same night, so the admin checks and adjusts.
 */
export function fillWeekly(times: RoundTimes[]): RoundTimes[] {
  let last: Date | null = null
  return times.map((t) => {
    if (t.locksAt) {
      last = new Date(t.locksAt)
      return t
    }
    if (last === null) return t
    // Calendar days, not hours: the lockout keeps its local time when daylight saving changes.
    last.setDate(last.getDate() + 7)
    return { ...t, locksAt: toLocalInput(last.toISOString()) }
  })
}

/** Fixture admin: make the regular-season draw before the season starts, then schedule each finals week. */
export function useFixtureAdmin() {
  const query = useSeason()
  const [rounds, setRounds] = useState<number | null>(null)
  const [finalName, setFinalName] = useState<string | null>(null)
  const [times, setTimes] = useState<Record<number, RoundTimes>>({})
  const make = useLeagueCommand((g, a: { year: number; rounds: number }) => g.makeFixture(a.year, a.rounds))
  const schedule = useLeagueCommand((g, a: { year: number; name: string }) => g.scheduleFinals(a.year, a.name))
  const lockouts = useLeagueCommand((g, a: { year: number; lockouts: Lockout[] }) => g.setLockouts(a.year, a.lockouts))
  const byes = useLeagueCommand((g, year: number) => g.loadAflByes(year))
  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const year = season.season
  const regular = season.rounds.filter((r) => r.stage === 'regular')
  const finals = season.rounds.filter((r) => r.stage !== 'regular')
  const count = rounds ?? (regular.length || DEFAULT_ROUNDS)
  const coaches = season.coaches.length
  const fixed = fixtureFixed(season)
  const next = nextFinal(season)
  const name = finalName ?? (next.stage ? defaultFinalName(next.stage) : '')
  const games = (r: Round) => r.matches.map((m, i) => ({ key: i, label: matchLabel(season, m) }))
  const saved = (r: Round): RoundTimes => ({ aflRound: aflRoundOf(r), locksAt: toLocalInput(r.locksAt) })
  const timesOf = (r: Round) => times[r.round] ?? saved(r)
  const setTime = (r: Round, patch: Partial<RoundTimes>) => setTimes({ ...times, [r.round]: { ...timesOf(r), ...patch } })
  const changed = season.rounds.filter((r) => {
    const t = times[r.round]
    return t && (t.aflRound !== aflRoundOf(r) || t.locksAt !== toLocalInput(r.locksAt))
  })
  const byeRounds = Object.keys(season.aflByes ?? {})
  // Goes by the AFL round as typed, so changing it shows who'll be off before it's saved.
  const clubsOff = (r: Round) => (season.aflByes?.[timesOf(r).aflRound] ?? []).map((c) => CLUBS[c] ?? c)
  const week = (r: Round) => ({
    key: r.round,
    title: r.name,
    games: games(r),
    byes: clubsOff(r).length ? `AFL byes: ${listOf(clubsOff(r))}` : null,
    aflRound: { id: `afl-round-${r.round}`, label: 'AFL round', value: timesOf(r).aflRound, set: (n: number) => setTime(r, { aflRound: n }) },
    locksAt: { id: `locks-at-${r.round}`, label: 'Teams lock', value: timesOf(r).locksAt, set: (v: string) => setTime(r, { locksAt: v }) },
  })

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
      canMake: !fixed && coaches >= 2 && !make.isPending,
      making: make.isPending,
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
      scheduling: schedule.isPending,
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
      weeks: finals.map(week),
    },
    draw: regular.map(week),
    byes: {
      help: byeRounds.length
        ? `AFL byes are in for AFL round${byeRounds.length === 1 ? '' : 's'} ${listOf(byeRounds)}. Coaches can\u2019t name a player whose club has a bye. Fetch them again if the AFL changes its fixture.`
        : 'Fetch the AFL\u2019s byes. Coaches can plan for them in the draft, and can\u2019t name a player whose club isn\u2019t playing that round.',
      show: season.status !== 'complete',
      loading: byes.isPending,
      load: async () => {
        try {
          const saved = await byes.mutateAsync(year)
          toast.success(`AFL byes saved for ${Object.keys(saved.aflByes ?? {}).length} rounds.`)
        } catch (e) {
          report(e)
        }
      },
    },
    lockouts: {
      help: 'Teams lock at the first bounce of each round\u2019s AFL round, in your time zone. Fill weekly copies the first time a week at a time; check the nights that differ.',
      canFill: season.rounds.some((r) => timesOf(r).locksAt) && season.rounds.some((r) => !timesOf(r).locksAt),
      fill: () => {
        const filled = fillWeekly(season.rounds.map(timesOf))
        setTimes(Object.fromEntries(season.rounds.map((r, i) => [r.round, filled[i]])))
      },
      canSave: changed.length > 0 && !lockouts.isPending,
      saving: lockouts.isPending,
      saveLabel: changed.length ? `Save ${changed.length} lockout${changed.length === 1 ? '' : 's'}` : 'Save lockouts',
      save: async () => {
        try {
          await lockouts.mutateAsync({
            year,
            lockouts: changed.map((r) => ({ round: r.round, aflRound: timesOf(r).aflRound, locksAt: fromLocalInput(timesOf(r).locksAt) })),
          })
          setTimes({})
          toast.success('Lockout times saved.')
        } catch (e) {
          report(e)
        }
      },
    },
  }
}

export type FixtureAdminVm = Extract<ReturnType<typeof useFixtureAdmin>, { ready: true }>
