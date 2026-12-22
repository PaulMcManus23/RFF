import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { ladder, matchResult, resultOf, scoreLineup } from './compute'
import { unfinishedRound } from './fixture'
import { roundText } from './share-text'
import type { Season, Slot, SlotCode, TeamScoring } from './types'
import shared from '@/test-fixtures/scoring-cases.json'

const team = (pts: (number | null)[]): Slot[] =>
  (['F', 'F', 'F', 'M', 'M', 'M', 'T', 'R', 'EF', 'EM', 'ET', 'ER'] as SlotCode[]).map((pos, i) => ({
    pos, player: `P${i}`, club: 'COL', points: pts[i],
  }))

describe('team scoring', () => {
  // Forwards 10, 20, 5 and emergency forward 30; everyone else 10.
  const lineup = team([10, 20, 5, 10, 10, 10, 10, 10, 30, 0, 0, 0])

  it('emergencies mode ignores an emergency when every starter played', () => {
    expect(scoreLineup(lineup, 'emergencies').total).toBe(35 + 30 + 10 + 10)
  })

  it('best-of mode counts the top three forwards, emergency included', () => {
    const scored = scoreLineup(lineup, 'best-of')
    expect(scored.total).toBe(60 + 30 + 10 + 10)
    expect(scored.slots[8]).toMatchObject({ counts: true, replaces: 2 })
    expect(scored.slots[2].counts).toBe(false)
  })

  it('both modes bring an emergency in for a starter who did not play', () => {
    const missing = team([10, 20, null, 10, 10, 10, 10, 10, 4, 0, 0, 0])
    expect(scoreLineup(missing, 'emergencies').total).toBe(34 + 30 + 20)
    expect(scoreLineup(missing, 'best-of').total).toBe(34 + 30 + 20)
  })

  it('a did-not-play ruling stops a recorded score counting', () => {
    const ruled = team([10, 20, 5, 10, 10, 10, 10, 10, 30, 0, 0, 0])
    ruled[0].dnp = true
    expect(scoreLineup(ruled, 'best-of').total).toBe(55 + 30 + 20)
  })
})

describe('byes and emergencies for any position', () => {
  const slot = (pos: Slot['pos'], points: number | null): Slot => ({ pos, player: 'P', club: 'COL', points })

  it('brings an EA in for the first starter who did not play, whatever the position', () => {
    const lineup = [slot('F', 10), slot('M', null), slot('R', null), slot('EA', 7), slot('EA', 5)]
    const scored = scoreLineup(lineup, 'emergencies')
    expect(scored.total).toBe(22)
    expect(scored.slots.slice(3).map((s) => s.replaces)).toEqual([1, 2])
    expect(scoreLineup([slot('F', 10), slot('EA', 7)], 'emergencies').total).toBe(10)
  })

  it('counts a bye as a game with its own points, and its score for the ladder and score of the week', () => {
    const base = { ...demoSeason, rounds: demoSeason.rounds.slice(0, 1) }
    const id = base.coaches[0].id
    const bye = { home: id, away: null, homeLineup: [slot('F', 999)], awayLineup: [] }
    const round = { ...base.rounds[0], round: 2, matches: [bye] }
    const before = ladder(base).find((r) => r.coach.id === id)!
    const after = ladder({ ...base, rounds: [...base.rounds, round] }).find((r) => r.coach.id === id)!

    expect(after).toMatchObject({ played: before.played + 1, won: before.won, lost: before.lost, byes: 1 })
    expect(after.ladderPoints).toBe(before.ladderPoints + base.settings.pointsBye)
    expect(after.pointsFor).toBe(before.pointsFor + 999)
    expect(after.sow).toBe(before.sow + 1)
    expect(after.form.slice(-1)).toEqual(['B'])
    expect(matchResult(bye)).toMatchObject({ complete: true, draw: false, winner: null, loser: null })
    expect(matchResult({ ...bye, homeLineup: [slot('F', null)] }).complete).toBe(false)
  })

  it('counts a side that scored nothing as beaten once the round is locked', () => {
    // Mirrored in LadderTests.cs.
    const base: Season = { ...demoSeason, rounds: demoSeason.rounds.slice(0, 1), lockedRounds: [] }
    const [home, away] = [base.coaches[0].id, base.coaches[1].id]
    const shutOut = { home, away, homeLineup: [slot('F', 50)], awayLineup: [slot('F', null)] }
    const open = { ...base, rounds: [...base.rounds, { ...base.rounds[0], round: 2, matches: [shutOut] }] }
    const locked = { ...open, lockedRounds: [2] }
    const row = (s: Season, id: string) => ladder(s).find((r) => r.coach.id === id)!

    expect(unfinishedRound(open)?.round).toBe(2)
    expect(unfinishedRound(locked)).toBeUndefined()
    expect(row(open, away).played).toBe(row(base, away).played)
    expect(row(locked, away)).toMatchObject({ played: row(base, away).played + 1, lost: row(base, away).lost + 1 })
    expect(row(locked, home).won).toBe(row(base, home).won + 1)
    expect(resultOf(locked, shutOut)).toMatchObject({ complete: true, winner: home, awayTotal: 0 })
    expect(roundText(locked, 2)).toContain(' 0')
    expect(roundText(open, 2)).toContain('–')
  })
})

// The same cases run in C# (SharedScoringCasesTests.cs): the two scorers must agree.
describe('shared scoring cases', () => {
  it.each(shared.cases)('$name', (c) => {
    const lineup: Slot[] = c.lineup.map((s, i) => ({ player: `Player ${i}`, club: null, ...s, pos: s.pos as SlotCode }))
    const scored = scoreLineup(lineup, c.teamScoring as TeamScoring)
    expect(scored.total).toBe(c.total)
    expect(scored.slots.map((s) => s.counts)).toEqual(c.counts)
    expect(scored.slots.flatMap((s, i) => (s.replacedBy === undefined ? [] : [[i, s.replacedBy]]))).toEqual(c.replaced)
  })
})
