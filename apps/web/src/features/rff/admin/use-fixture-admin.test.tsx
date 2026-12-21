import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { useFixtureAdmin } from './use-fixture-admin'

const ready = (vm: ReturnType<typeof useFixtureAdmin>) => {
  if (!vm.ready) throw new Error('not ready')
  return vm
}

describe('fixture admin', () => {
  it('makes a new season\u2019s fixture', async () => {
    const { result, gateway } = await renderWithLeague(useFixtureAdmin, { season: { status: 'setup', rounds: [], lockedRounds: [] } })
    await expect.poll(() => result.current.ready).toBe(true)

    const vm = ready(result.current)
    expect(vm.description).toBe('2026 has no fixture yet. Make it before the season starts.')
    expect(vm.regular).toMatchObject({ rounds: 21, summary: 'Everyone plays everyone 3 times.', makeLabel: 'Make fixture', canMake: true })
    expect(vm.finals.blocked).toBe('Finals follow the regular season.')

    act(() => vm.regular.setRounds(14))
    expect(ready(result.current).regular.summary).toBe('Everyone plays everyone twice.')
    await act(() => ready(result.current).regular.make())

    expect((await gateway.getSeason(2026)).rounds).toHaveLength(14)
    await expect.poll(() => ready(result.current).draw.length).toBe(14)
    expect(ready(result.current).regular.makeLabel).toBe('Remake fixture')
    expect(ready(result.current).draw[0].games[0].label).toMatch(/^\w+ v \w+$/)
  })

  it('keeps the fixture once the season has started, and waits for the last round before the finals', async () => {
    const regular = demoSeason.rounds.filter((r) => r.stage === 'regular')
    const { result } = await renderWithLeague(useFixtureAdmin, { season: { rounds: regular } })
    await expect.poll(() => result.current.ready).toBe(true)

    const vm = ready(result.current)
    expect(vm.regular).toMatchObject({ fixed: true, canMake: false })
    expect(vm.finals).toMatchObject({
      stageLabel: 'Next: Finals week 1',
      name: 'Finals week 1',
      blocked: 'Waiting on Round 21: every game needs a result.',
      canSchedule: false,
    })
  })

  it('schedules the next finals week under the name given', async () => {
    const regular = demoSeason.rounds.filter((r) => r.stage === 'regular')
    const done = regular.map((r) => (r.round === 21 ? { ...r, matches: regular[13].matches } : r))
    const { result, gateway } = await renderWithLeague(useFixtureAdmin, { season: { rounds: done } })
    await expect.poll(() => result.current.ready).toBe(true)

    act(() => ready(result.current).finals.setName('Qualifying finals'))
    expect(ready(result.current).finals).toMatchObject({ canSchedule: true, scheduleLabel: 'Schedule Qualifying finals' })
    await act(() => ready(result.current).finals.schedule())

    const saved = await gateway.getSeason(2026)
    expect(saved.status).toBe('finals')
    expect(saved.rounds.slice(-1)[0]).toMatchObject({ round: 22, stage: 'finals1', name: 'Qualifying finals' })
    await expect.poll(() => ready(result.current).finals.stageLabel).toBe('Next: Preliminary final')
    expect(ready(result.current).finals.weeks).toHaveLength(1)
  })
})
