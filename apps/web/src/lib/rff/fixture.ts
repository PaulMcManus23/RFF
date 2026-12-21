// The draw. A season started in the app has no rounds until an admin makes its fixture, and its
// finals are scheduled a week at a time once the ladder (or the week before) settles who plays.
// Mirrors api/src/Rff.Domain/Fixtures/Fixtures.cs.
import { CommandError, type CommandResult } from './command'
import { matchResult } from './compute'
import { finalsFormat } from './finals'
import { isUnderWay } from './seasons'
import type { Match, Round, Season, Stage } from './types'

/** The most regular-season rounds a fixture can have. */
export const MAX_ROUNDS = 40

const fixtureOf = (home: string, away: string): Match => ({ home, away, homeLineup: [], awayLineup: [] })

/**
 * A round robin (circle method): the first coach stays put and the rest rotate, so everyone plays
 * everyone once every `coaches - 1` rounds. The first coach swaps home and away every other round,
 * and each repeat of the cycle swaps every game, so home games even out.
 */
export function roundRobin(coachIds: string[], rounds: number): Round[] {
  const n = coachIds.length
  const [fixed, ...rest] = coachIds
  return Array.from({ length: rounds }, (_, r) => {
    const cycle = Math.floor(r / (n - 1))
    const turn = r % (n - 1)
    const order = [fixed, ...rest.slice(rest.length - turn), ...rest.slice(0, rest.length - turn)]
    const matches = Array.from({ length: n / 2 }, (_, i) => {
      const swap = (i === 0 && turn % 2 === 1) !== (cycle % 2 === 1)
      const [home, away] = [order[i], order[n - 1 - i]]
      return swap ? fixtureOf(away, home) : fixtureOf(home, away)
    })
    return { round: r + 1, stage: 'regular' as const, name: `Round ${r + 1}`, matches }
  })
}

/** What a fixture of `rounds` rounds means for this many coaches, in words. */
export function fixtureSummary(coaches: number, rounds: number): string {
  if (coaches < 2 || coaches % 2) return 'A fixture needs an even number of coaches.'
  const cycle = coaches - 1
  const full = Math.floor(rounds / cycle)
  const left = rounds % cycle
  const times = full === 1 ? 'once' : full === 2 ? 'twice' : `${full} times`
  if (!full) return `${rounds} of the ${cycle} rounds it takes for everyone to play everyone once.`
  return `Everyone plays everyone ${times}${left ? `, then ${left} more round${left === 1 ? '' : 's'}` : ''}.`
}

/** Makes (or remakes) the regular-season fixture. Only before the season starts: after that, teams and scores hang off it. */
export function makeFixture(season: Season, rounds: number): CommandResult {
  if (isUnderWay(season.status)) throw new CommandError(`The ${season.season} fixture is fixed: the season has started.`)
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > MAX_ROUNDS)
    throw new CommandError(`A fixture has between 1 and ${MAX_ROUNDS} rounds.`)
  const n = season.coaches.length
  if (n < 2 || n % 2) throw new CommandError(`A fixture needs an even number of coaches; ${season.season} has ${n}.`)
  return {
    season: { ...season, rounds: roundRobin(season.coaches.map((c) => c.id), rounds) },
    action: 'fixture',
    detail: `${season.season} fixture made: ${rounds} rounds`,
  }
}

const defaultFinalNames: Partial<Record<Stage, string>> = {
  finals1: 'Finals week 1',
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
    (r) => r.stage === 'regular' && r.matches.some((m) => !matchResult(m, season.settings.teamScoring).complete)
  )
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
