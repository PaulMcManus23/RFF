import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { fillWeekly, fromLocalInput, toLocalInput, useFixtureAdmin } from './use-fixture-admin'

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

  it('draws a bye each round for an odd number of coaches', async () => {
    const { result } = await renderWithLeague(useFixtureAdmin, {
      season: { status: 'setup', rounds: [], lockedRounds: [], coaches: demoSeason.coaches.slice(0, 7) },
    })
    await expect.poll(() => result.current.ready).toBe(true)
    expect(ready(result.current).regular).toMatchObject({ summary: 'Everyone plays everyone 3 times, with 3 byes each.', canMake: true })

    await act(() => ready(result.current).regular.make())
    await expect.poll(() => ready(result.current).draw.length).toBe(21)
    expect(ready(result.current).draw[0].games[3].label).toMatch(/^\w+ \(bye\)$/)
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

  it('fetches the AFL\u2019s byes and shows them on each week', async () => {
    const { result, gateway } = await renderWithLeague(useFixtureAdmin)
    await expect.poll(() => result.current.ready).toBe(true)
    expect(ready(result.current).byes).toMatchObject({ show: true, loading: false })
    expect(ready(result.current).draw[11].byes).toBeNull()

    await act(() => ready(result.current).byes.load())
    await expect.poll(() => ready(result.current).draw[11].byes).toBe('AFL byes: Adelaide, Collingwood, Geelong and Sydney')
    expect(ready(result.current).byes.help).toMatch(/^AFL byes are in for AFL rounds 12, 13 and 21\./)
    expect((await gateway.getSeason(2026)).audit[0]).toMatchObject({ action: 'fixture', detail: 'AFL byes set for AFL rounds 12, 13, 21' })

    // Goes by the AFL round as typed.
    act(() => ready(result.current).draw[0].aflRound.set(13))
    expect(ready(result.current).draw[0].byes).toBe('AFL byes: Carlton and Melbourne')
  })

  it('fetches byes before there’s a fixture, for coaches to draft by', async () => {
    const { result, gateway } = await renderWithLeague(useFixtureAdmin, { season: { status: 'drafting', rounds: [], lockedRounds: [] } })
    await expect.poll(() => result.current.ready).toBe(true)
    expect(ready(result.current).byes.show).toBe(true)
    await act(() => ready(result.current).byes.load())
    expect((await gateway.getSeason(2026)).aflByes).toMatchObject({ 13: ['CAR', 'MEL'] })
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

describe('fill weekly', () => {
  it('copies the first lockout a week at a time into the empty ones after it', () => {
    const filled = fillWeekly([
      { aflRound: 1, locksAt: '' },
      { aflRound: 2, locksAt: '2027-03-12T19:40' },
      { aflRound: 3, locksAt: '' },
      { aflRound: 4, locksAt: '2027-03-27T16:15' },
      { aflRound: 5, locksAt: '' },
    ])
    expect(filled.map((t) => t.locksAt)).toEqual(['', '2027-03-12T19:40', '2027-03-19T19:40', '2027-03-27T16:15', '2027-04-03T16:15'])
  })

  it('reads and writes the admin\u2019s own time zone', () => {
    expect(toLocalInput(fromLocalInput('2027-03-12T19:40')!)).toBe('2027-03-12T19:40')
    expect(fromLocalInput('')).toBeNull()
  })
})

describe('lockout times on the fixture page', () => {
  it('saves only the rounds that changed', async () => {
    const { result, gateway } = await renderWithLeague(useFixtureAdmin, { season: { status: 'setup', rounds: [], lockedRounds: [] } })
    await expect.poll(() => result.current.ready).toBe(true)
    await act(() => ready(result.current).regular.make())
    await expect.poll(() => ready(result.current).draw.length).toBe(21)

    expect(ready(result.current).lockouts).toMatchObject({ canSave: false, canFill: false })
    act(() => ready(result.current).draw[0].locksAt.set('2027-03-12T19:40'))
    act(() => ready(result.current).draw[1].aflRound.set(3))
    expect(ready(result.current).lockouts).toMatchObject({ canSave: true, canFill: true, saveLabel: 'Save 2 lockouts' })
    await act(() => ready(result.current).lockouts.save())

    const saved = await gateway.getSeason(2026)
    expect(saved.rounds[0].locksAt).toBe(fromLocalInput('2027-03-12T19:40'))
    expect(saved.rounds[1].aflRound).toBe(3)
    await expect.poll(() => ready(result.current).draw[0].locksAt.value).toBe('2027-03-12T19:40')
    expect(ready(result.current).lockouts.canSave).toBe(false)
  })
})
