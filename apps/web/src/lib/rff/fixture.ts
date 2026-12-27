// The draw. A season started in the app has no rounds until an admin makes its fixture, and its
// finals are scheduled a week at a time once the ladder (or the week before) settles who plays.
// Mirrors api/src/Rff.Domain/Fixtures/Fixtures.cs.
import { CommandError, type CommandResult } from './command'
import { isFinal, resultOf } from './compute'
import { finalsFormat } from './finals'
import { hasScores, isPastLockout } from './lineup-rules'
import { isUnderWay } from './seasons'
import type { Match, Round, Season, Stage } from './types'

/** The most regular-season rounds a fixture can have. */
export const MAX_ROUNDS = 40

const fixtureOf = (home: string, away: string | null): Match => ({ home, away, homeLineup: [], awayLineup: [] })

/**
 * A round robin (circle method): the first coach stays put and the rest rotate, so everyone plays
 * everyone once every `coaches - 1` rounds. The first coach swaps home and away every other round,
 * and each repeat of the cycle swaps every game, so home games even out.
 *
 * An odd number of coaches adds an empty place to the circle. Whoever meets it has a bye, listed
 * last in the round, so everyone has one bye every cycle of `coaches` rounds.
 */
export function roundRobin(coachIds: string[], rounds: number): Round[] {
  const places: (string | null)[] = coachIds.length % 2 ? [...coachIds, null] : coachIds
  const n = places.length
  const [fixed, ...rest] = places
  return Array.from({ length: rounds }, (_, r) => {
    const cycle = Math.floor(r / (n - 1))
    const turn = r % (n - 1)
    const order = [fixed, ...rest.slice(rest.length - turn), ...rest.slice(0, rest.length - turn)]
    const games = Array.from({ length: n / 2 }, (_, i) => {
      const swap = (i === 0 && turn % 2 === 1) !== (cycle % 2 === 1)
      const [home, away] = [order[i], order[n - 1 - i]]
      if (home === null || away === null) return fixtureOf((home ?? away)!, null)
      return swap ? fixtureOf(away, home) : fixtureOf(home, away)
    })
    const matches = [...games.filter((m) => m.away !== null), ...games.filter((m) => m.away === null)]
    return { round: r + 1, stage: 'regular' as const, name: `Round ${r + 1}`, matches }
  })
}

/** What a fixture of `rounds` rounds means for this many coaches, in words. */
export function fixtureSummary(coaches: number, rounds: number): string {
  if (coaches < 2) return 'A fixture needs at least 2 coaches.'
  const odd = coaches % 2 === 1
  const cycle = odd ? coaches : coaches - 1
  const full = Math.floor(rounds / cycle)
  const left = rounds % cycle
  const times = full === 1 ? 'once' : full === 2 ? 'twice' : `${full} times`
  if (!full) return `${rounds} of the ${cycle} rounds it takes for everyone to play everyone once${odd ? ', with one coach on a bye each round' : ''}.`
  const byes = odd ? `, with ${full} bye${full === 1 ? '' : 's'} each` : ''
  return `Everyone plays everyone ${times}${byes}${left ? `, then ${left} more round${left === 1 ? '' : 's'}` : ''}.`
}

/**
 * Whether the fixture is fixed: once the season starts, teams and scores hang off its rounds. A
 * season with no rounds yet (a draft finished before the fixture was made) can still get one.
 */
export const fixtureFixed = (season: Season) => isUnderWay(season.status) && season.rounds.length > 0

/** Makes (or remakes) the regular-season fixture, before the season starts or while it has none. */
export function makeFixture(season: Season, rounds: number): CommandResult {
  if (fixtureFixed(season)) throw new CommandError(`The ${season.season} fixture is fixed: the season has started.`)
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > MAX_ROUNDS)
    throw new CommandError(`A fixture has between 1 and ${MAX_ROUNDS} rounds.`)
  const n = season.coaches.length
  if (n < 2) throw new CommandError(`A fixture needs at least 2 coaches; ${season.season} has ${n}.`)
  return {
    season: { ...season, rounds: roundRobin(season.coaches.map((c) => c.id), rounds) },
    action: 'fixture',
    detail: `${season.season} fixture made: ${rounds} rounds`,
  }
}

const defaultFinalNames: Partial<Record<Stage, string>> = {
  finals1: 'Finals week 1',
  finals2: 'Finals week 2',
  prelim: 'Preliminary final',
  grand: 'Grand final',
}

/** The finals week to schedule next, or null when they are all scheduled. Throws for a format that isn't available. */
export function nextFinalsStage(season: Season): Stage | null {
  const scheduled = new Set(season.rounds.map((r) => r.stage))
  return finalsFormat(season.settings.finalsFormat).stages.find((s) => !scheduled.has(s)) ?? null
}

export const defaultFinalName = (stage: Stage) => defaultFinalNames[stage] ?? stage

/** The first regular-season round that still has a game without a result, if any. */
export function unfinishedRound(season: Season): Round | undefined {
  return season.rounds.find(
    (r) => r.stage === 'regular' && r.matches.some((m) => !resultOf(season, m).complete)
  )
}

/**
 * The round the league is up to: the last one to start (its lockout has passed, or it has scores)
 * until an admin locks it, then the next. It goes by the lock and not by results, since every game
 * can have a score long before the round is over. Undefined while there's no fixture. Only the web app
 * needs this, to know where to open.
 */
export function currentRound(season: Season, now: Date): Round | undefined {
  const rounds = [...season.rounds].sort((a, b) => a.round - b.round)
  const last = rounds.map((r) => isFinal(season, r) || isPastLockout(r, now) || hasScores(r)).lastIndexOf(true)
  const over = last >= 0 && isFinal(season, rounds[last])
  return rounds[Math.min(over ? last + 1 : Math.max(last, 0), rounds.length - 1)]
}

/**
 * Schedules the next finals week from the ladder and the finals already played. The first one
 * also moves the season to finals. `name` defaults to the week's usual name.
 */
export function scheduleFinals(season: Season, name?: string): CommandResult {
  if (season.status !== 'in-season' && season.status !== 'finals')
    throw new CommandError(`Finals are scheduled once the season is under way; ${season.season} isn't.`)
  if (!season.rounds.some((r) => r.stage === 'regular')) throw new CommandError(`${season.season} has no fixture yet.`)
  const unfinished = unfinishedRound(season)
  if (unfinished) throw new CommandError(`${unfinished.name} isn't finished: every game needs a result before the finals.`)
  const stage = nextFinalsStage(season)
  if (!stage) throw new CommandError(`The ${season.season} finals are all scheduled.`)
  const pairings = finalsFormat(season.settings.finalsFormat).pairings(season, stage)
  const round: Round = {
    round: Math.max(...season.rounds.map((r) => r.round)) + 1,
    stage,
    name: name?.trim() || defaultFinalName(stage),
    matches: pairings.map((p) => fixtureOf(p.home, p.away)),
  }
  return {
    season: { ...season, status: 'finals', rounds: [...season.rounds, round] },
    action: 'fixture',
    detail: `${round.name} scheduled`,
  }
}

/** The AFL round a round is played in: its own number unless an admin says otherwise. */
export const aflRoundOf = (round: Round) => round.aflRound ?? round.round

/** The AFL round an RFF round is played in, and when its teams lock. A null `locksAt` clears the lockout. */
export type Lockout = { round: number; aflRound: number; locksAt: string | null }

/** The earliest and latest AFL round (the AFL's Opening Round is round 0). */
const AFL_ROUNDS = { first: 0, last: 30 }

/** Ends in Z or an offset such as +11:00. */
const HAS_OFFSET = /T.*(Z|[+-]\d{2}:?\d{2})$/i

/**
 * Sets when teams lock for some rounds: the first bounce of the AFL round each is played in.
 * Rounds left out keep what they had.
 */
export function setLockouts(season: Season, lockouts: Lockout[]): CommandResult {
  if (!lockouts.length) throw new CommandError('No rounds to set.')
  const byRound = new Map<number, Lockout>()
  for (const l of lockouts) {
    if (!season.rounds.some((r) => r.round === l.round)) throw new CommandError(`${season.season} has no round ${l.round}.`)
    if (byRound.has(l.round)) throw new CommandError(`Round ${l.round} is listed twice.`)
    if (!Number.isInteger(l.aflRound) || l.aflRound < AFL_ROUNDS.first || l.aflRound > AFL_ROUNDS.last)
      throw new CommandError(`An AFL round is between ${AFL_ROUNDS.first} and ${AFL_ROUNDS.last}.`)
    if (l.locksAt !== null && Number.isNaN(Date.parse(l.locksAt))) throw new CommandError(`Round ${l.round}'s lockout isn't a time.`)
    // Without an offset the browser and the API would each read the time in their own time zone.
    if (l.locksAt !== null && !HAS_OFFSET.test(l.locksAt))
      throw new CommandError(`Round ${l.round}'s lockout needs a time zone (like 2030-03-14T19:40:00+11:00).`)
    byRound.set(l.round, l)
  }
  const rounds = season.rounds.map((r) => {
    const l = byRound.get(r.round)
    if (!l) return r
    const { aflRound: _a, locksAt: _l, ...rest } = r
    return {
      ...rest,
      ...(l.aflRound === r.round ? {} : { aflRound: l.aflRound }),
      ...(l.locksAt === null ? {} : { locksAt: new Date(l.locksAt).toISOString() }),
    }
  })
  const [only] = lockouts
  const name = (n: number) => season.rounds.find((r) => r.round === n)!.name
  return {
    season: { ...season, rounds },
    action: 'fixture',
    detail:
      lockouts.length > 1
        ? `Lockouts set for ${lockouts.length} rounds`
        : `${name(only.round)}: ${only.locksAt === null ? 'lockout cleared' : 'lockout set'} (AFL round ${only.aflRound})`,
  }
}
