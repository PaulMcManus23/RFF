import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { CommandError } from './command'
import { aflRoundOf } from './afl-rounds'
import { currentRound, fixtureSummary, makeFixture, nextFinalsStage, roundRobin, scheduleFinals, setLockouts } from './fixture'
import { finalsFormat, placings } from './finals'
import { coachesIn, ladder } from './compute'
import { saveSettings } from './season-commands'
import type { Round, Season } from './types'

const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const pair = (home: string, away: string) => [home, away].sort().join('-')

/** A season being set up: the demo's coaches, no rounds. */
const setup: Season = { ...demoSeason, status: 'setup', rounds: [], lockedRounds: [] }
/** The demo's regular season with every game played (round 21 scored like round 14, the same games), no finals yet. */
const regularDone = (): Season => ({
  ...demoSeason,
  lockedRounds: [],
  rounds: demoSeason.rounds
    .filter((r) => r.stage === 'regular')
    .map((r) => (r.round === 21 ? { ...r, matches: demoSeason.rounds.find((x) => x.round === 14)!.matches } : r)),
})
/** Finals week scores from another round's games, so every final has a result. */
const playLike = (finals: Round, from: Round): Round => ({
  ...finals,
  matches: finals.matches.map((m, i) => ({ ...m, homeLineup: from.matches[i].homeLineup, awayLineup: from.matches[i].awayLineup })),
})

describe('the current round', () => {
  const now = new Date('2027-04-01T10:00:00Z')
  const fixture = makeFixture(setup, 5).season
  /** The fixture with each round's lockout, scores (from the demo's round 1) and lock as given. */
  const at = (rounds: Record<number, { locksAt?: string; scored?: boolean; locked?: boolean }>): Season => ({
    ...fixture,
    status: 'in-season',
    lockedRounds: Object.keys(rounds).map(Number).filter((n) => rounds[n].locked),
    rounds: fixture.rounds.map((r) => ({
      ...r,
      ...(rounds[r.round]?.locksAt ? { locksAt: rounds[r.round].locksAt } : {}),
      ...(rounds[r.round]?.scored ? { matches: demoSeason.rounds[0].matches } : {}),
    })),
  })
  const current = (rounds: Parameters<typeof at>[0]) => currentRound(at(rounds), now)?.round
  const [past, coming] = ['2027-04-01T09:00:00Z', '2027-04-08T09:00:00Z']

  it('is the first round until one has started', () => {
    expect(current({})).toBe(1)
    expect(current({ 1: { locksAt: coming } })).toBe(1)
  })

  it('is the round that has locked out or has scores, even once every game has some', () => {
    expect(current({ 1: { locked: true }, 2: { locksAt: past }, 3: { locksAt: coming } })).toBe(2)
    expect(current({ 1: { locked: true }, 2: { scored: true } })).toBe(2)
  })

  it('moves on when an admin locks it, or the next round starts', () => {
    expect(current({ 1: { scored: true, locked: true } })).toBe(2)
    expect(current({ 1: { scored: true }, 2: { locksAt: past } })).toBe(2)
  })

  it('stays on the last round once it is locked', () => {
    expect(current({ 5: { scored: true, locked: true } })).toBe(5)
  })

  it('is nothing without a fixture', () => {
    expect(currentRound(setup, now)).toBeUndefined()
  })
})

describe('round robin', () => {
  it('has everyone play everyone once every cycle', () => {
    const rounds = roundRobin(ids, 21)
    for (let cycle = 0; cycle < 3; cycle++) {
      const games = rounds.slice(cycle * 7, cycle * 7 + 7).flatMap((r) => r.matches.map((m) => pair(m.home, m.away!)))
      expect(new Set(games).size).toBe(28)
    }
  })

  it('gives every coach one game a round', () => {
    for (const r of roundRobin(ids, 21)) expect(r.matches.flatMap((m) => [m.home, m.away]).sort()).toEqual(ids)
  })

  it('evens out home games', () => {
    const rounds = roundRobin(ids, 14)
    for (const id of ids) expect(rounds.filter((r) => r.matches.some((m) => m.home === id)).length).toBe(7)
  })

  it('makes the same draw as the API', () => {
    // Mirrored in api/tests/Rff.Domain.Tests/FixtureTests.cs.
    const [r1, r2] = roundRobin(ids, 2)
    expect(r1.matches.map((m) => `${m.home}-${m.away}`)).toEqual(['a-h', 'b-g', 'c-f', 'd-e'])
    expect(r2.matches.map((m) => `${m.home}-${m.away}`)).toEqual(['g-a', 'h-f', 'b-e', 'c-d'])
  })

  it('gives an odd number of coaches a bye each, every cycle', () => {
    const seven = ids.slice(0, 7)
    const rounds = roundRobin(seven, 14)
    for (const r of rounds) {
      expect(r.matches.flatMap(coachesIn).sort()).toEqual(seven)
      expect(r.matches.map((m) => m.away === null)).toEqual([false, false, false, true])
    }
    for (const cycle of [rounds.slice(0, 7), rounds.slice(7)]) {
      const games = cycle.flatMap((r) => r.matches)
      expect(games.filter((m) => m.away === null).map((m) => m.home).sort()).toEqual(seven)
      expect(new Set(games.filter((m) => m.away !== null).map((m) => pair(m.home, m.away!))).size).toBe(21)
    }
    for (const id of seven) expect(rounds.flatMap((r) => r.matches).filter((m) => m.home === id && m.away !== null)).toHaveLength(6)
  })

  it('makes the same draw with byes as the API', () => {
    // Mirrored in api/tests/Rff.Domain.Tests/FixtureTests.cs.
    const draw = roundRobin(ids.slice(0, 5), 3).map((r) => r.matches.map((m) => `${m.home}-${m.away ?? 'bye'}`))
    expect(draw).toEqual([
      ['b-e', 'c-d', 'a-bye'],
      ['e-a', 'b-c', 'd-bye'],
      ['a-d', 'e-c', 'b-bye'],
    ])
  })

  it('numbers and names regular rounds, with no teams named yet', () => {
    const [first] = roundRobin(ids, 1)
    expect(first).toMatchObject({ round: 1, stage: 'regular', name: 'Round 1' })
    expect(first.matches[0]).toMatchObject({ homeLineup: [], awayLineup: [] })
  })

  it('says what a number of rounds means', () => {
    expect(fixtureSummary(8, 21)).toBe('Everyone plays everyone 3 times.')
    expect(fixtureSummary(8, 15)).toBe('Everyone plays everyone twice, then 1 more round.')
    expect(fixtureSummary(8, 5)).toBe('5 of the 7 rounds it takes for everyone to play everyone once.')
    expect(fixtureSummary(7, 21)).toBe('Everyone plays everyone 3 times, with 3 byes each.')
    expect(fixtureSummary(11, 12)).toBe('Everyone plays everyone once, with 1 bye each, then 1 more round.')
    expect(fixtureSummary(7, 5)).toBe('5 of the 7 rounds it takes for everyone to play everyone once, with one coach on a bye each round.')
    expect(fixtureSummary(1, 21)).toBe('A fixture needs at least 2 coaches.')
  })
})

describe('making the fixture', () => {
  it('makes the regular season before the season starts', () => {
    const { season, action, detail } = makeFixture(setup, 21)
    expect(season.rounds).toHaveLength(21)
    expect(season.rounds[0].matches.flatMap((m) => [m.home, m.away]).sort()).toEqual(demoSeason.coaches.map((c) => c.id).sort())
    expect({ action, detail }).toEqual({ action: 'fixture', detail: '2026 fixture made: 21 rounds' })
  })

  it('remakes it while the season is still being set up', () => {
    expect(makeFixture(makeFixture(setup, 21).season, 14).season.rounds).toHaveLength(14)
  })

  it('is fixed once the season starts', () => {
    expect(() => makeFixture(demoSeason, 21)).toThrow(/fixed: the season has started/)
  })

  it('can still be made for a season that started without one (its draft finished first)', () => {
    expect(makeFixture({ ...setup, status: 'in-season' }, 21).season.rounds).toHaveLength(21)
  })

  it('needs two coaches and a sensible number of rounds', () => {
    expect(() => makeFixture({ ...setup, coaches: setup.coaches.slice(0, 1) }, 21)).toThrow(/at least 2 coaches; 2026 has 1/)
    expect(() => makeFixture(setup, 0)).toThrow(CommandError)
    expect(() => makeFixture(setup, 41)).toThrow(/between 1 and 40/)
  })

  it('has to be made before the season can start', () => {
    expect(() => saveSettings(setup, setup.settings, 'in-season')).toThrow(/can't start without a fixture/)
    expect(saveSettings(makeFixture(setup, 21).season, setup.settings, 'in-season').season.status).toBe('in-season')
  })
})

describe('scheduling finals', () => {
  it('plays 1st v 2nd and 3rd v 4th in week 1, and moves the season to finals', () => {
    const season = regularDone()
    const top = ladder(season).map((r) => r.coach.id)
    const { season: next, action, detail } = scheduleFinals(season)
    const week1 = next.rounds.slice(-1)[0]!
    expect(week1).toMatchObject({ round: 22, stage: 'finals1', name: 'Finals week 1' })
    expect(week1.matches.map((m) => [m.home, m.away])).toEqual([[top[0], top[1]], [top[2], top[3]]])
    expect(next.status).toBe('finals')
    expect({ action, detail }).toEqual({ action: 'fixture', detail: 'Finals week 1 scheduled' })
  })

  it('waits for every regular-season game to have a result', () => {
    expect(() => scheduleFinals({ ...demoSeason, rounds: demoSeason.rounds.filter((r) => r.stage === 'regular') })).toThrow(
      /Round 21 isn't finished/
    )
  })

  it('waits for the week before, then schedules the next week', () => {
    let season = scheduleFinals(regularDone()).season
    expect(() => scheduleFinals(season)).toThrow(/earlier final has no result/)
    season = { ...season, rounds: season.rounds.map((r) => (r.stage === 'finals1' ? playLike(r, season.rounds[0]) : r)) }
    const week1 = season.rounds.slice(-1)[0]!
    const prelim = scheduleFinals(season, '  ').season.rounds.slice(-1)[0]!
    expect(prelim).toMatchObject({ round: 23, stage: 'prelim', name: 'Preliminary final' })
    expect(prelim.matches.map((m) => [m.home, m.away])).toEqual(finalsFormat('top4').pairings(season, 'prelim').map((p) => [p.home, p.away]))
    expect(prelim.matches[0].away).not.toBe(week1.matches[0].home)
  })

  it('takes a name for the week', () => {
    const played = demoSeason.rounds.filter((r) => r.stage !== 'grand')
    const season: Season = { ...regularDone(), status: 'finals', rounds: [...regularDone().rounds, ...played.filter((r) => r.stage !== 'regular')] }
    expect(nextFinalsStage(season)).toBe('grand')
    expect(scheduleFinals(season, 'The Big One').season.rounds.slice(-1)[0]).toMatchObject({ stage: 'grand', name: 'The Big One', round: 24 })
  })

  it('stops once every week is scheduled', () => {
    expect(() => scheduleFinals({ ...demoSeason, status: 'finals', rounds: regularDone().rounds.concat(demoSeason.rounds.filter((r) => r.stage !== 'regular')) })).toThrow(
      /all scheduled/
    )
  })

  it('only happens during the season', () => {
    expect(() => scheduleFinals({ ...regularDone(), status: 'drafting' })).toThrow(/isn't/)
  })
})

describe('top 5 finals (McIntyre)', () => {
  const top5 = (): Season => ({ ...regularDone(), settings: { ...demoSeason.settings, finalsFormat: 'top5' } })
  const scoreLast = (season: Season): Season => ({
    ...season,
    rounds: season.rounds.map((r, i) => (i === season.rounds.length - 1 ? playLike(r, season.rounds[0]) : r)),
  })

  it('plays 2nd v 3rd and 4th v 5th, then brings in 1st against the winner of 2v3', () => {
    const top = ladder(top5()).map((r) => r.coach.id)
    let season = scheduleFinals(top5()).season
    const week1 = season.rounds.slice(-1)[0]!
    expect(week1.matches.map((m) => [m.home, m.away])).toEqual([[top[1], top[2]], [top[3], top[4]]])

    season = scoreLast(season)
    const week2 = scheduleFinals(season).season.rounds.slice(-1)[0]!
    expect(week2).toMatchObject({ stage: 'finals2', name: 'Finals week 2' })
    expect(week2.matches[0].home).toBe(top[0])
    expect(week2.matches.map((m) => [m.home, m.away])).toEqual(finalsFormat('top5').pairings(season, 'finals2').map((p) => [p.home, p.away]))
  })

  it('runs to a grand final, and places like the top 4', () => {
    let season = top5()
    for (const stage of ['finals1', 'finals2', 'prelim', 'grand']) {
      season = scoreLast(scheduleFinals(season).season)
      expect(season.rounds.slice(-1)[0].stage).toBe(stage)
    }
    expect(nextFinalsStage(season)).toBeNull()
    const grand = season.rounds.slice(-1)[0].matches[0]
    const place = placings(season)
    expect([place.first, place.second].sort()).toEqual([grand.home, grand.away].sort())
    expect(place.third).toBeDefined()
  })
})

describe('placings', () => {
  it('decides a drawn grand final by the drawn-final rule', () => {
    const grand = demoSeason.rounds.find((r) => r.stage === 'grand')!
    const m = grand.matches[0]
    const drawn: Season = {
      ...demoSeason,
      rounds: demoSeason.rounds.map((r) => (r === grand ? { ...r, matches: [{ ...m, awayLineup: m.homeLineup }] } : r)),
    }
    const table = ladder(drawn).map((r) => r.coach.id)
    const higher = table.indexOf(m.home) < table.indexOf(m.away!) ? m.home : m.away!
    expect(placings(drawn).first).toBe(higher)
  })
})

describe('lockout times', () => {
  const made = makeFixture(setup, 21).season

  it('sets each round\u2019s AFL round and lockout, and leaves the rest as they were', () => {
    const { season, action, detail } = setLockouts(made, [
      { round: 1, aflRound: 1, locksAt: '2027-03-12T08:40:00Z' },
      { round: 2, aflRound: 3, locksAt: null },
    ])
    expect(season.rounds[0]).toMatchObject({ locksAt: '2027-03-12T08:40:00.000Z' })
    expect(season.rounds[0].aflRound).toBeUndefined()
    expect(aflRoundOf(season.rounds[1])).toBe(3)
    expect(season.rounds[1].locksAt).toBeUndefined()
    expect(season.rounds[2]).toBe(made.rounds[2])
    expect({ action, detail }).toEqual({ action: 'fixture', detail: 'Lockouts set for 2 rounds' })
  })

  it('says what changed for one round, and clears a lockout', () => {
    const set = setLockouts(made, [{ round: 4, aflRound: 4, locksAt: '2027-04-02T08:40:00Z' }])
    expect(set.detail).toBe('Round 4: lockout set (AFL round 4)')
    const cleared = setLockouts(set.season, [{ round: 4, aflRound: 4, locksAt: null }])
    expect(cleared.season.rounds[3].locksAt).toBeUndefined()
    expect(cleared.detail).toBe('Round 4: lockout cleared (AFL round 4)')
  })

  it('refuses rounds that don\u2019t exist, doubles, bad AFL rounds and bad times', () => {
    expect(() => setLockouts(made, [])).toThrow(/No rounds/)
    expect(() => setLockouts(made, [{ round: 30, aflRound: 30, locksAt: null }])).toThrow(/no round 30/)
    expect(() => setLockouts(made, [{ round: 1, aflRound: 1, locksAt: null }, { round: 1, aflRound: 1, locksAt: null }])).toThrow(/twice/)
    expect(() => setLockouts(made, [{ round: 1, aflRound: 31, locksAt: null }])).toThrow(/between 0 and 30/)
    expect(() => setLockouts(made, [{ round: 1, aflRound: 1, locksAt: 'Thursday' }])).toThrow(/isn't a time/)
    expect(() => setLockouts(made, [{ round: 1, aflRound: 1, locksAt: '2027-03-14T19:40' }])).toThrow(/time zone/)
    expect(setLockouts(made, [{ round: 1, aflRound: 1, locksAt: '2027-03-14T19:40:00+11:00' }]).season.rounds[0].locksAt).toBe('2027-03-14T08:40:00.000Z')
  })

  it('an AFL round is the round\u2019s own number until it\u2019s set', () => {
    expect(aflRoundOf(made.rounds[6])).toBe(7)
  })
})
