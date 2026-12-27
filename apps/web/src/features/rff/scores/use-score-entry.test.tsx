import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { toast } from 'sonner'
import type { ScoreEdit } from '@/lib/rff/season-commands'
import { createDemoGateway, demoByeSeason, demoSeason, demoStatsSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { useAuthStore } from '@/stores/auth-store'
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

describe('a bye', () => {
  it('has one team to score', async () => {
    const { result, gateway } = await renderWithLeague(useScoreEntry, { season: demoByeSeason() })
    await expect.poll(() => result.current.ready).toBe(true)
    const mi = ready(result.current).matches.findIndex((m) => m.away === null && !m.home.carriedNote)
    expect(mi).toBeGreaterThanOrEqual(0)

    act(() => ready(result.current).matches[mi].home.slots[0].setPoints('17'))
    await act(() => ready(result.current).save())
    const match = (await gateway.getSeason(2026)).rounds.find((r) => r.round === 21)!.matches[mi]
    expect(match).toMatchObject({ away: null, awayLineup: [] })
    expect(match.homeLineup[0].points).toBe(17)
  })
})

describe("the AFL's stats", () => {
  const open = async (gateway = createDemoGateway(demoStatsSeason())) => {
    const { result } = await renderWithLeague(useScoreEntry, { gateway })
    await expect.poll(() => result.current.ready).toBe(true)
    const slots = () => ready(result.current).matches.flatMap((m) => [m.home, ...(m.away ? [m.away] : [])]).flatMap((s) => s.slots)
    return { vm: () => ready(result.current), slots, gateway }
  }

  it('fills blank scores, keeps the ones entered, and saves nothing until asked', async () => {
    const { vm, slots, gateway } = await open()
    const entered = slots().filter((s) => s.points !== '')
    await act(() => vm().fetch())

    expect(vm().afl!.headline).toMatch(/^\d+ scores filled in from the AFL/)
    expect(vm().afl!.detail).toContain('AFL Round 21: 8 of 9 matches finished')
    for (const before of entered) expect(slots().find((s) => s.key === before.key)!.points).toBe(before.points)
    expect(slots().filter((s) => s.note?.text === 'Match not finished').every((s) => s.points === '' || !s.useAfl)).toBe(true)
    const saved = async () => (await gateway.getSeason(2026)).rounds.find((r) => r.round === 21)!.matches.flatMap((m) => m.homeLineup).filter((s) => s.points !== null).length
    const before = await saved()
    await act(() => vm().save())
    expect(await saved()).toBeGreaterThan(before)
    expect(vm().afl!.headline).not.toContain('filled in')
  })

  it("swaps in the AFL's score only when chosen", async () => {
    const { vm, slots } = await open()
    await act(() => vm().fetch())
    const different = slots().find((s) => s.useAfl && s.note?.warn && s.note.text !== "AFL: didn't play")!
    await act(() => different.useAfl!())
    const after = slots().find((s) => s.key === different.key)!
    expect(`AFL: ${after.points}`).toBe(different.note!.text)
    expect(after.note).toBeNull()
  })

  it('only compares a locked round', async () => {
    const { vm, slots } = await open(createDemoGateway())
    await act(() => vm().selectRound('20'))
    expect(vm().fetchLabel).toBe('Compare with AFL')
    const before = slots().map((s) => s.points)
    await act(() => vm().fetch())
    expect(vm().afl!.headline).toMatch(/differ from the AFL\.$/)
    expect(slots().map((s) => s.points)).toEqual(before)
    expect(slots().every((s) => !s.useAfl && !s.menu)).toBe(true)
    expect(vm().canSave).toBe(false)
  })

  it('drops an answer for a round no longer shown', async () => {
    let answer = () => {}
    const demo = createDemoGateway(demoStatsSeason())
    const { vm } = await open({ ...demo, loadStats: async (y, r) => (await new Promise<void>((done) => (answer = done)), demo.loadStats(y, r)) })
    let fetching = Promise.resolve()
    await act(async () => void (fetching = vm().fetch()))
    await act(() => vm().selectRound('20'))
    await act(async () => (answer(), await fetching))
    await vi.waitFor(() => expect(vm().fetching).toBe(false))
    expect(vm().afl).toBeNull()
    expect(vm().canSave).toBe(false)
  })
})

describe('ruling that a player did not play', () => {
  beforeEach(() => useAuthStore.setState({ session: { coachId: 'alex', name: 'Alex', isAdmin: true, token: 't' } }))
  afterEach(() => useAuthStore.setState({ session: null }))

  it('is undone without leaving a change to save', async () => {
    const { result } = await renderWithLeague(useScoreEntry)
    await expect.poll(() => result.current.ready).toBe(true)
    const slot = () => ready(result.current).matches[0].home.slots[0]
    await act(() => slot().menu!.toggleDnp())
    expect(slot()).toMatchObject({ dnp: true, menu: { rule: 'Undo did not play' } })
    expect(ready(result.current).saveLabel).toBe('Save 1')
    await act(() => slot().menu!.toggleDnp())
    expect(slot().dnp).toBe(false)
    expect(ready(result.current).canSave).toBe(false)
  })
})

describe('the round', () => {
  it('is the one the address names, else the first still open', async () => {
    const round = async (address: string) => {
      const { result } = await renderWithLeague(useScoreEntry, { address })
      await expect.poll(() => result.current.ready).toBe(true)
      return ready(result.current).round
    }
    expect(await round('/scores?round=20')).toBe('20')
    expect(await round('/scores')).toBe('21')
    expect(await round('/scores?round=99')).toBe('21')
  })

  it('takes nothing typed for one round into another, by the picker or the back button', async () => {
    const { result, router } = await renderWithLeague(useScoreEntry, { address: '/scores?round=21' })
    await expect.poll(() => result.current.ready).toBe(true)
    const type = () => act(() => ready(result.current).matches[0].home.slots[0].setPoints('17'))
    type()
    expect(ready(result.current).saveLabel).toBe('Save 1')
    await act(() => ready(result.current).selectRound('22'))
    await expect.poll(() => ready(result.current)).toMatchObject({ round: '22', saveLabel: 'Save' })
    type()
    expect(ready(result.current).saveLabel).toBe('Save 1')
    act(() => router.history.back())
    await expect.poll(() => ready(result.current)).toMatchObject({ round: '21', saveLabel: 'Save' })
  })

  it('links to its own page', async () => {
    const { result } = await renderWithLeague(useScoreEntry)
    await expect.poll(() => result.current.ready).toBe(true)
    expect(ready(result.current).roundPage).toEqual({ label: 'View Round 21', search: { round: 21 } })
  })
})

describe('the best scores', () => {
  it('count, and the ones they beat are marked', async () => {
    const { result } = await renderWithLeague(useScoreEntry)
    await expect.poll(() => result.current.ready).toBe(true)
    await act(() => ready(result.current).selectRound('20'))
    expect(ready(result.current).round).toBe('20')
    const sides = ready(result.current).matches.flatMap((m) => (m.away ? [m.home, m.away] : [m.home]))
    for (const side of sides) {
      const sum = side.slots.filter((s) => s.counts).reduce((n, s) => n + Number(s.points), 0)
      expect(side.total).toBe(sum)
      for (const s of side.slots) expect(s.beaten).toBe(s.points !== '' && !s.dnp && !s.counts)
    }
    const slots = sides.flatMap((s) => s.slots)
    expect(slots.some((s) => s.beaten && !s.isEmergency)).toBe(true)
    expect(slots.some((s) => s.counts && s.isEmergency)).toBe(true)
  })
})

describe('someone else saving first', () => {
  const start = async (season = demoSeason) => {
    const { result, gateway } = await renderWithLeague(useScoreEntry, { season })
    await expect.poll(() => result.current.ready).toBe(true)
    const vm = () => ready(result.current)
    const mi = vm().matches.findIndex((m) => m.home.slots[0].named && !m.home.carriedNote && m.home.slots[0].points === '')
    const slot = (i: number) => vm().matches[mi].home.slots[i]
    const saved = async (i: number) => (await gateway.getSeason(2026)).rounds.find((r) => r.round === 21)!.matches[mi].homeLineup[i]
    /** What another person, with the same page open, saves. */
    const other = (edit: Partial<ScoreEdit>) => gateway.saveScores(2026, 21, [{ match: mi, side: 'home', slot: 0, ...edit }])
    return { vm, slot, saved, other }
  }
  const points = { ...demoSeason, settings: { ...demoSeason.settings, scoreEntry: 'points' as const } }

  it('keeps both when the scores are for different players', async () => {
    const { vm, slot, saved, other } = await start(points)
    act(() => slot(1).setPoints('22'))
    await other({ points: 11 })
    await act(() => vm().save())
    expect([(await saved(0)).points, (await saved(1)).points]).toEqual([11, 22])
  })

  it('shows their score, then lets you keep yours', async () => {
    const error = vi.spyOn(toast, 'error')
    const { vm, slot, saved, other } = await start(points)
    act(() => slot(0).setPoints('22'))
    await other({ points: 11 })

    await act(() => vm().save())
    expect(error).toHaveBeenLastCalledWith(expect.stringContaining(`${slot(0).player} (now 11)`))
    expect((await saved(0)).points).toBe(11)
    expect(slot(0)).toMatchObject({ points: 22, dirty: true, theirs: { text: 'Someone else entered 11' } })

    await act(() => vm().save())
    expect((await saved(0)).points).toBe(22)
    expect(slot(0).theirs).toBeNull()
  })

  it('lets you take theirs instead', async () => {
    const { vm, slot, saved, other } = await start(points)
    act(() => slot(0).setPoints('22'))
    await other({ points: 11 })
    await act(() => vm().save())

    act(() => slot(0).theirs!.use())
    expect(slot(0)).toMatchObject({ points: 11, dirty: false, theirs: null })
    expect(vm().canSave).toBe(false)
    expect((await saved(0)).points).toBe(11)
  })

  it('merges stats, and going over one leaves their others', async () => {
    const { vm, slot, saved, other } = await start(demoStatsSeason())
    act(() => slot(0).stats[1].set('2'))
    await other({ stats: { goals: 3 } })
    await act(() => vm().save())
    expect((await saved(0)).stats).toEqual({ goals: 3, behinds: 2 })

    act(() => slot(0).stats[0].set('4'))
    await other({ stats: { goals: 5, behinds: 1 } })
    await act(() => vm().save())
    expect(slot(0).theirs?.text).toBe('Someone else entered 31')
    await act(() => vm().save())
    expect((await saved(0)).stats).toEqual({ goals: 4, behinds: 1 })
  })
})
