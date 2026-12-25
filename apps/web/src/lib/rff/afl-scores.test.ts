import { describe, expect, it } from 'vitest'
import { demoSeason, demoStatsSeason } from '@/test-fixtures/demo-season'
import { aflEdit, aflScores, compareWithAfl } from './afl-scores'
import type { PlayerGame } from './player-stats'
import type { Season, Slot } from './types'

const pool = demoSeason.players.filter((p) => p.aflId !== undefined)
const [one] = pool
const elsewhere = pool.find((p) => p.club !== one.club)!
const unlinked = demoSeason.players.find((p) => p.aflId === undefined)!

const slot = (p: { player: string; club: string | null }, over: Partial<Slot> = {}): Slot => ({ pos: 'F', player: p.player, club: p.club, points: null, ...over })
const game = (p: typeof one, over: Partial<PlayerGame> = {}): PlayerGame => ({
  matchId: 'M1', aflId: p.aflId!, player: 'As the AFL spells it', club: p.club!, goals: 2, behinds: 1, disposals: 20, tackles: 0, hitouts: 0, marks: 5, ...over,
})
const lookUp = (games: PlayerGame[], loaded = 8, season: Season = demoSeason) =>
  aflScores(season, { round: { round: 5, name: 'Round 5', matches: 9, finished: loaded, loaded }, games })

describe('what the AFL says about a named player', () => {
  it('scores them at the position they were named in', () => {
    const of = lookUp([game(one)])
    expect(of(slot(one))).toEqual({ kind: 'played', stats: { goals: 2, behinds: 1 }, points: 13 })
    expect(of(slot(one, { pos: 'ER' }))).toMatchObject({ points: 10 })
    // They played, and scored nothing: that's a 0, not a blank.
    expect(of(slot(one, { pos: 'T' }))).toEqual({ kind: 'played', stats: { tackles: 0 }, points: 0 })
  })

  it("tells who didn't play from who hasn't yet", () => {
    const teammate = { ...game(one), aflId: 1 }
    expect(lookUp([teammate])(slot(one)).kind).toBe('absent')
    expect(lookUp([teammate])(slot(elsewhere)).kind).toBe('waiting')
    // Every match is over, so a club without a game had a bye.
    expect(lookUp([teammate], 9)(slot(elsewhere)).kind).toBe('absent')
  })

  it('leaves what it can not know to a person', () => {
    const of = lookUp([game(one), game(one, { matchId: 'M2' })])
    expect(of(slot(one))).toEqual({ kind: 'manual', why: 'twice' })
    expect(of(slot(unlinked))).toEqual({ kind: 'manual', why: 'unlinked' })
    expect(of(slot(elsewhere, { pos: 'EA' }))).toEqual({ kind: 'manual', why: 'any-position' })
  })
})

describe('comparing a score with the AFL', () => {
  const played = { kind: 'played', stats: { goals: 2, behinds: 1 }, points: 13 } as const

  it('knows the same, blank and different', () => {
    const compare = (over: Partial<Slot>) => compareWithAfl(demoSeason, slot(one, over), played)
    expect([compare({ points: 13 }), compare({}), compare({ points: 12 }), compare({ points: 13, dnp: true })]).toEqual(['same', 'blank', 'different', null])
    expect(compareWithAfl(demoSeason, slot(one, { points: 6 }), { kind: 'absent' })).toBe('different')
    expect(compareWithAfl(demoSeason, slot(one), { kind: 'absent' })).toBe('same')
    expect(compareWithAfl(demoSeason, slot(one, { points: 6 }), { kind: 'waiting' })).toBeNull()
  })

  it('spots different stats that come to the same points', () => {
    const season = demoStatsSeason()
    expect(compareWithAfl(season, slot(one, { points: 13, stats: { goals: 1, behinds: 7 } }), played)).toBe('different')
    expect(compareWithAfl(season, slot(one, { points: 12, stats: { goals: 2 } }), { ...played, stats: { goals: 2, behinds: 0 }, points: 12 })).toBe('same')
  })

  it("makes the edit the season's scoring takes", () => {
    expect(aflEdit(demoSeason, played)).toEqual({ points: 13 })
    expect(aflEdit(demoStatsSeason(), played)).toEqual({ stats: { goals: 2, behinds: 1 } })
    expect(aflEdit(demoStatsSeason(), { kind: 'absent' })).toEqual({ stats: {} })
    expect(aflEdit(demoSeason, { kind: 'waiting' })).toBeNull()
  })
})
