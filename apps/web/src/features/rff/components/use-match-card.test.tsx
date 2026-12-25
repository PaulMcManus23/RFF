import { describe, expect, it } from 'vitest'
import { act } from 'react'
import { renderHook } from 'vitest-browser-react'
import type { Match, Slot, SlotCode, TeamScoring } from '@/lib/rff/types'
import { demoSeason } from '@/test-fixtures/demo-season'
import { useMatchCard } from './use-match-card'

const [home, away] = demoSeason.coaches.map((c) => c.id)
const slot = (pos: SlotCode, points: number | null, over: Partial<Slot> = {}): Slot => ({ pos, player: `Player ${pos}`, club: null, points, ...over })

const card = async (homeLineup: Slot[], over: Partial<Match> = {}, teamScoring: TeamScoring = 'best-of') => {
  const match: Match = { home, away, homeLineup, awayLineup: [slot('F', 5)], ...over }
  const season = { ...demoSeason, settings: { ...demoSeason.settings, teamScoring } }
  return (await renderHook(() => useMatchCard({ season, match }))).result
}

describe('a match card', () => {
  it('marks the scores that count and the ones they beat', async () => {
    const { home: side } = (await card([slot('F', 4), slot('F', 9), slot('EF', 7)])).current
    expect(side.total).toBe('16')
    expect(side.lineup.map((s) => [s.counts, s.beaten])).toEqual([[false, true], [true, false], [true, false]])
    expect(side.lineup.map((s) => s.pointsLabel)).toEqual(['4', '9', '7'])
  })

  it('says which emergencies were not needed under the emergency rule', async () => {
    const { home: side } = (await card([slot('F', 4), slot('EF', 7)], {}, 'emergencies')).current
    expect(side.lineup.map((s) => [s.counts, s.beaten])).toEqual([[true, false], [false, true]])
  })

  it("calls a starter out only once the match has a result, or they're ruled out", async () => {
    const team = [slot('F', null), slot('M', 20), slot('T', 8, { dnp: true }), slot('EM', null)]
    const labels = (r: Awaited<ReturnType<typeof card>>) => r.current.home.lineup.map((s) => s.pointsLabel)
    expect(labels(await card(team))).toEqual(['DNP', '20', 'DNP', '–'])
    expect(labels(await card(team, { awayLineup: [slot('F', null)] }))).toEqual(['–', '20', 'DNP', '–'])
  })

  it('has one side in a bye, which nobody loses', async () => {
    const vm = (await card([slot('F', 4)], { away: null, awayLineup: [] })).current
    expect(vm).toMatchObject({ away: null, middle: 'BYE', home: { lost: false, total: '4' } })
  })

  it('opens and closes the lineups', async () => {
    const result = await card([slot('F', 4)])
    expect(result.current).toMatchObject({ open: false, toggleLabel: 'Show lineups' })
    act(() => result.current.toggle())
    expect(result.current).toMatchObject({ open: true, toggleLabel: 'Hide lineups' })
  })
})
