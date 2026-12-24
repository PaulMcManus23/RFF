import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createDemoGateway } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { useLoadStats } from './use-load-stats'

const ready = (vm: ReturnType<typeof useLoadStats>) => {
  if (!vm.ready) throw new Error('not ready')
  return vm
}

async function open(gateway = createDemoGateway()) {
  const { result } = await renderWithLeague(() => useLoadStats(2026), { gateway })
  await vi.waitFor(() => expect(result.current.ready).toBe(true))
  return () => ready(result.current)
}

describe('loading player stats', () => {
  it('says what is stored and offers only rounds with finished matches', async () => {
    const vm = await open()
    expect(vm().rows[0]).toMatchObject({ name: 'Round 1', complete: true, action: 'Load again' })
    expect(vm().rows[20].status).toContain('4 of 9 matches loaded')
    expect(vm().rows[21]).toMatchObject({ status: 'Not played yet', action: null })
    expect(vm().loadAllLabel).toBe('Load 1 round')
  })

  it('loads what is missing', async () => {
    const vm = await open()
    await act(() => vm().loadAll())
    expect(vm().rows[20].complete).toBe(true)
    expect(vm()).toMatchObject({ canLoadAll: false, busy: false, loadAllLabel: 'All loaded' })
  })

  it('keeps the rounds loaded before one fails', async () => {
    const demo = createDemoGateway()
    const rounds = [1, 2, 3].map((round) => ({ round, name: `Round ${round}`, matches: 9, finished: 9, loaded: 0 }))
    const loadStats = vi.fn(async (_: number, round: number) => {
      if (round === 2) throw new Error('No answer.')
      return { ...rounds[round - 1], loaded: 9 }
    })
    const vm = await open({ ...demo, getStatRounds: async () => rounds, loadStats })
    await act(() => vm().loadAll())
    expect(vm().rows.map((r) => r.complete)).toEqual([true, false, false])
    expect(loadStats).toHaveBeenCalledTimes(2)
    expect(vm().canLoadAll).toBe(true)
  })
})
