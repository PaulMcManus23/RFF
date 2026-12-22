import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { ladder, matchResult } from './compute'
import { ladderText, roundText } from './share-text'

describe('text for the chat', () => {
  it('sets the ladder out in a fixed-width block, with a line under the last finals place', () => {
    const lines = ladderText(demoSeason).split('\n')
    // Round 21 has no results yet in the demo season.
    expect(lines[0]).toBe('*RFF 2026 ladder* after round 20')
    expect(lines[1]).toBe('```')
    expect(lines[2]).toMatch(/^# Coach +Pts W-L-D +For$/)
    const rows = ladder(demoSeason)
    expect(lines[3]).toMatch(new RegExp(`^1 ${rows[0].coach.name} +${rows[0].ladderPoints} `))
    // Four in the finals: the line comes after the fourth coach.
    expect(lines[7]).toMatch(/^-+$/)
    expect(lines[7]).toHaveLength(lines[2].length)
    expect(lines.slice(-2)).toEqual(['```', 'Top 4 make the finals.'])
    // Every row is as wide as the heading or narrower: the columns line up.
    for (const line of lines.slice(3, -2)) expect(line.length).toBeLessThanOrEqual(lines[2].length)
  })

  it('gives a round a line a game, winner first', () => {
    const round = demoSeason.rounds.find((r) => r.round === 20)!
    const lines = roundText(demoSeason, 20).split('\n')
    expect(lines[0]).toBe('*Round 20* · RFF 2026')
    expect(lines).toHaveLength(1 + round.matches.length + 1)
    const first = matchResult(round.matches[0], demoSeason.settings.teamScoring)
    const winner = demoSeason.coaches.find((c) => c.id === first.winner)!.name
    expect(lines[1]).toMatch(new RegExp(`^${winner} [\\d,]+ (def|drew with) `))
    expect(lines[lines.length - 1]).toMatch(/^Score of the week: .+ [\d,]+$/)
  })

  it('shows byes, and games still to play', () => {
    const round = demoSeason.rounds.find((r) => r.round === 21)!
    const unplayed = { ...round, matches: [...round.matches, { home: 'alex', away: null, homeLineup: [], awayLineup: [] }] }
    const season = { ...demoSeason, rounds: demoSeason.rounds.map((r) => (r.round === 21 ? unplayed : r)) }
    const lines = roundText(season, 21).split('\n')
    expect(lines[1]).toMatch(/^\w+ – v \w+ –$/)
    expect(lines[lines.length - 1]).toBe('Alex – (bye)')
  })
})
