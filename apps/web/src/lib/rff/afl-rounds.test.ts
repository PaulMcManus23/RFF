import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { aflRoundOf, byeRounds, byesOf, hasBye, setAflByes } from './afl-rounds'
import { setLockouts } from './fixture'

const round = (season = demoSeason, n = 21) => season.rounds.find((r) => r.round === n)!

describe('AFL byes', () => {
  it('go by the AFL round a week is played in', () => {
    const { season } = setAflByes(demoSeason, { 21: ['GEE', 'ADE'], 24: ['COL'] })
    expect(byesOf(season, round(season))).toEqual(['ADE', 'GEE'])
    expect([hasBye(season, round(season), 'GEE'), hasBye(season, round(season), 'COL'), hasBye(season, round(season), null)]).toEqual([true, false, false])

    const moved = setLockouts(season, [{ round: 21, aflRound: 24, locksAt: null }]).season
    expect(aflRoundOf(round(moved))).toBe(24)
    expect(byesOf(moved, round(moved))).toEqual(['COL'])
  })

  it('list the rounds that have them: the AFL’s own until there’s a fixture', () => {
    const { season } = setAflByes(demoSeason, { 21: ['ADE'], 24: ['COL'] })
    const moved = setLockouts(season, [{ round: 21, aflRound: 24, locksAt: null }]).season
    expect(byeRounds({ ...moved, rounds: [round(moved)] })).toEqual([{ round: 21, name: 'Round 21', clubs: ['COL'] }])
    expect(byeRounds({ ...season, rounds: [] })).toEqual([
      { round: 21, name: 'AFL round 21', clubs: ['ADE'] },
      { round: 24, name: 'AFL round 24', clubs: ['COL'] },
    ])
  })

  it('are nobody’s until they’re known', () => {
    expect(byesOf(demoSeason, round())).toEqual([])
    expect(byeRounds(demoSeason)).toEqual([])
    expect(byeRounds({ ...demoSeason, rounds: [] })).toEqual([])
  })

  it('replace what was there, and say which rounds', () => {
    const first = setAflByes(demoSeason, { 12: ['GEE'], 11: ['ADE'], 13: [] })
    expect([first.action, first.detail]).toEqual(['fixture', 'AFL byes set for AFL rounds 11, 12'])
    const second = setAflByes(first.season, { 0: ['COL'] })
    expect(second.season.aflByes).toEqual({ 0: ['COL'] })
    expect(second.detail).toBe('AFL byes set for AFL round 0')
  })

  it('refuse clubs and rounds there aren’t, and nothing at all', () => {
    expect(() => setAflByes(demoSeason, { 11: ['XYZ'] })).toThrow("There's no AFL club XYZ.")
    expect(() => setAflByes(demoSeason, { 31: ['ADE'] })).toThrow(/between 0 and 30/)
    expect(() => setAflByes(demoSeason, { 11: [] })).toThrow('No byes to set.')
  })
})
