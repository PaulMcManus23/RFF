import { describe, expect, it } from 'vitest'
import { act } from 'react'
import { demoStatsSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { useScoreEntry } from './use-score-entry'

const ready = (vm: ReturnType<typeof useScoreEntry>) => {
  if (!vm.ready) throw new Error('not ready')
  return vm
}

describe('entering stats', () => {
  it('asks for the stats each position scores and works out the points as you type', async () => {
    const { result, gateway } = await renderWithLeague(useScoreEntry, { season: demoStatsSeason() })
    await expect.poll(() => result.current.ready).toBe(true)

    const vm = ready(result.current)
    expect(vm.entersStats).toBe(true)
    // A match with nothing in yet (and not Alex's carried-over team).
    const mi = vm.matches.findIndex((m) => m.home.slots[0].pointsLabel === '–' && m.home.slots[0].named && !m.home.carriedNote)
    const forward = vm.matches[mi].home.slots[0]
    const ruck = vm.matches[mi].home.slots[7]
    expect(forward.stats.map((s) => s.label)).toEqual(['goals', 'behinds'])
    expect(ruck.stats.map((s) => s.label)).toEqual(['hit-outs', 'marks'])
    expect(forward.pointsLabel).toBe('–')

    act(() => forward.stats[0].set('3'))
    act(() => ready(result.current).matches[mi].home.slots[0].stats[1].set('2'))

    const after = ready(result.current).matches[mi].home.slots[0]
    expect(after.pointsLabel).toBe('20')
    expect(after.stats.map((s) => s.value)).toEqual([3, 2])

    await act(() => ready(result.current).save())
    const saved = await gateway.getSeason(2026)
    const slot = saved.rounds.find((r) => r.round === 21)!.matches[mi].homeLineup[0]
    expect(slot).toMatchObject({ points: 20, stats: { goals: 3, behinds: 2 } })
  })
})
