// Mirrors api/tests/Rff.Domain.Tests/FinalsTests.cs: the same made-up season and the same figures,
// so the web and the API agree on drawn finals, placings and the money they pay.
import { describe, expect, it } from 'vitest'
import { placings } from './finals'
import { money, prizeFor } from './money'
import { defaultSettings } from './season-commands'
import type { Match, Round, Season, SeasonSettings, Slot } from './types'

const coaches = ['alex', 'billie', 'casey', 'drew']

/** Twelve slots in the standard order; the eight starters each score `each`. */
const scoring = (each: number): Slot[] =>
  defaultSettings.slots.map((pos, i) => ({ pos, player: `P${i}`, club: 'COL', points: i < 8 ? each : null }))

const game = (home: string, homeEach: number, away: string, awayEach: number): Match => ({
  home,
  away,
  homeLineup: scoring(homeEach),
  awayLineup: scoring(awayEach),
})

const round = (n: number, stage: Round['stage'], name: string, ...matches: Match[]): Round => ({ round: n, stage, name, matches })

/**
 * Ladder after three rounds: alex 8 pts (272), casey 8 (208), billie 6 (232), drew 2 (168).
 * Score of the week: alex twice, casey once. Casey beats alex, billie beats drew, billie beats
 * alex in the prelim, then the grand final between casey (2nd) and billie (3rd, more points for) is drawn.
 */
const played = (drawnFinal: SeasonSettings['drawnFinal']): Season => ({
  season: 2030,
  status: 'complete',
  lockedRounds: [],
  settings: { ...defaultSettings, scoreEntry: 'points', drawnFinal },
  coaches: coaches.map((id, i) => ({ id, personId: id, name: id[0].toUpperCase() + id.slice(1), draftPosition: i + 1, owed: 0, paid: false })),
  rounds: [
    round(1, 'regular', 'Round 1', game('alex', 13, 'billie', 12), game('casey', 8, 'drew', 8)),
    round(2, 'regular', 'Round 2', game('alex', 9, 'casey', 11), game('billie', 10, 'drew', 7)),
    round(3, 'regular', 'Round 3', game('alex', 12, 'drew', 6), game('billie', 7, 'casey', 7)),
    round(4, 'finals1', 'Finals week 1', game('alex', 9, 'casey', 10), game('billie', 10, 'drew', 9)),
    round(5, 'prelim', 'Preliminary final', game('alex', 9, 'billie', 10)),
    round(6, 'grand', 'Grand final', game('casey', 10, 'billie', 10)),
  ],
  lists: Object.fromEntries(coaches.map((id) => [id, []])),
  players: [],
  honourRoll: [],
  records: [],
  audit: [],
})

describe('a drawn grand final', () => {
  it('goes to the higher seed, or to more points for, by the season rule', () => {
    expect(placings(played('higher-seed'))).toEqual({ first: 'casey', second: 'billie', third: 'alex' })
    expect(placings(played('points-for'))).toEqual({ first: 'billie', second: 'casey', third: 'alex' })
  })
})

describe('money', () => {
  it('pays the prize split to the top three and score of the week, as the API does', () => {
    const m = money(played('higher-seed'))
    expect([m.pool, m.prizePool]).toEqual([500, 470])
    expect(m.prizes).toEqual([282, 141, 47])
    const row = (id: string) => m.rows.find((r) => r.coach.id === id)!
    expect([row('alex').sowMoney, row('alex').prize, row('alex').balance]).toEqual([20, 47, -58])
    expect([row('casey').sowMoney, row('casey').prize, row('casey').balance]).toEqual([10, 282, 167])
    expect([row('billie').prize, row('billie').balance]).toEqual([141, 16])
    expect([row('drew').winnings, row('drew').balance]).toEqual([0, -125])
    expect(m.rows.map((r) => r.coach.id)).toEqual(['casey', 'billie', 'alex', 'drew'])
  })
  it('rounds prizes halves up to whole dollars, as the API does', () => {
    // 4 × $30 less 3 SOWs of $10 is $90; 35% of it is $31.50 (31.4999… in floating point).
    const season = played('higher-seed')
    const m = money({ ...season, settings: { ...season.settings, entryFee: 30, prizeSplit: [0.35, 0.35, 0.3] } })
    expect(m.prizes).toEqual([32, 32, 27])
    expect(prizeFor(-90, 0.35)).toBe(-32)
    expect(prizeFor(100.5, 0.1)).toBe(10)
  })

  it('pays no prizes in a finals format the app cannot run yet', () => {
    const season = played('higher-seed')
    const m = money({ ...season, settings: { ...season.settings, finalsFormat: 'top6' } })
    expect(m.rows.map((r) => r.prize)).toEqual([0, 0, 0, 0])
  })
})
