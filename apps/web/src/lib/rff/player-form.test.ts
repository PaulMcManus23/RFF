import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { byForm, figuresOf, minimumGames, ranksOf, trendOf, type FormLine } from './player-form'

const { settings } = demoSeason
const line = (aflId: number, games: number, tackles: number, recentTackles = 0): FormLine => ({
  aflId,
  games,
  total: { tackles, goals: games },
  recentGames: Math.min(5, games),
  recent: { tackles: recentTackles },
})
const figures = (...players: FormLine[]) => figuresOf({ year: 2026, rounds: 20, players }, settings)

describe('player form', () => {
  it('averages points a game at every position', () => {
    const f = figures(line(1, 10, 50, 30)).get(1)!
    expect(f.average).toEqual({ F: 6, M: 0, T: 20, R: 0 })
    expect(f.recent.T).toBe(24)
  })

  it('compares with the year before when they played', () => {
    const f = figures({ ...line(1, 10, 50), before: { games: 4, total: { tackles: 16 } } }, line(2, 10, 50))
    expect(f.get(1)!.before).toMatchObject({ games: 4, average: { T: 16 } })
    expect(f.get(2)!.before).toBeUndefined()
  })

  it("uses the season's own points", () => {
    const own = { ...settings, statPoints: { ...settings.statPoints, T: { tackles: 5 } } }
    expect(figuresOf({ year: 2026, rounds: 20, players: [line(1, 10, 50)] }, own).get(1)!.average.T).toBe(25)
  })

  it('calls 3 points either way a trend', () => {
    // 10 games at 20 a game; the last 5 at 23.2, 22.4 and 16.8.
    const trend = (recent: number) => trendOf(figures(line(1, 10, 50, recent)).get(1)!, 'T')
    expect([trend(29), trend(28), trend(21)]).toEqual(['up', null, 'down'])
  })

  it('ranks only players with enough games, sharing a rank when level', () => {
    const ranks = ranksOf(figures(line(1, 10, 50), line(2, 20, 100), line(3, 2, 40), line(4, 10, 40)), 10)
    expect(ranks.of).toBe(3)
    expect([1, 2, 3, 4].map((id) => ranks.rank.T.get(id))).toEqual([1, 1, undefined, 3])
  })

  it('sorts too few games below the rest, and no games last', () => {
    const f = figures(line(1, 10, 40), line(2, 2, 40), line(3, 10, 50))
    expect([9, 2, 1, 3].sort((a, b) => byForm('T', 10)(f.get(a), f.get(b)))).toEqual([3, 1, 2, 9])
  })

  it('asks for 10 games, or fewer early on, unless the coach says', () => {
    expect([1, 5, 25].map((rounds) => minimumGames(rounds, null))).toEqual([1, 3, 10])
    expect(minimumGames(25, 20)).toBe(20)
    expect(minimumGames(3, 20)).toBe(3)
    expect(minimumGames(0, 20)).toBe(1)
  })
})
