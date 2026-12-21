import { beforeEach, describe, expect, it } from 'vitest'
import { defaultLineup, isNamed, lineupOf } from '@/lib/rff/lineup-rules'
import { demoSeason } from '@/test-fixtures/demo-season'
import { useAuthStore } from '@/stores/auth-store'
import { renderWithLeague } from '@/test-utils/league'
import { useMyTeam, type MyTeamVm } from './use-my-team'

const open = (vm: ReturnType<typeof useMyTeam>) => {
  if (!vm.ready || !vm.open) throw new Error('expected an open round')
  return vm as MyTeamVm
}

describe('useMyTeam', () => {
  beforeEach(() => useAuthStore.getState().signIn({ coachId: 'alex', name: 'Alex', isAdmin: false, token: 'preview' }))

  const withLockout = (locksAt: string) => ({
    rounds: demoSeason.rounds.map((r) => (r.round === 21 ? { ...r, locksAt } : r)),
  })

  it('says when teams lock', async () => {
    const { result } = await renderWithLeague(() => useMyTeam(), { season: withLockout('2100-03-12T08:40:00.000Z') })
    await expect.poll(() => result.current.ready).toBe(true)
    expect(open(result.current).description).toMatch(/· teams lock \w{3}, 12 Mar, /)
  })

  it('closes the round once its lockout has passed', async () => {
    const { result } = await renderWithLeague(() => useMyTeam(), { season: withLockout('2000-03-12T08:40:00.000Z') })
    await expect.poll(() => result.current.ready).toBe(true)
    expect(result.current).toMatchObject({ open: false, message: 'No round is open for teams right now.' })
  })

  it('starts from last round’s team and says it carries over', async () => {
    const { result } = await renderWithLeague(() => useMyTeam())
    await expect.poll(() => result.current.ready).toBe(true)
    const vm = open(result.current)
    expect(vm.description).toMatch(/^Round 21, 2026/)
    expect(vm.status).toMatch(/your Round 20 team plays/)
    // Players delisted since then are left blank for the coach to fill.
    const expected = defaultLineup(demoSeason, 21, 'alex').slots.slice(0, 8).map((s) => (s.player ? `${s.player}|${s.club}` : ''))
    expect(vm.groups[0].slots.map((s) => s.value)).toEqual(expected)
    expect(vm.canSave).toBe(false)
  })

  it('saves the team through the gateway', async () => {
    const { result, act, gateway } = await renderWithLeague(() => useMyTeam())
    await expect.poll(() => result.current.ready).toBe(true)
    // Fill any starter left blank, then change an emergency.
    for (const i of open(result.current).groups[0].slots.keys()) {
      const slot = open(result.current).groups[0].slots[i]
      if (!slot.value) await act(() => slot.onChange(slot.options.find((o) => !o.disabled)!.value))
    }
    const emergency = open(result.current).groups[1].slots[0]
    await act(() => emergency.onChange(emergency.options.find((o) => !o.disabled && o.value !== emergency.value)!.value))
    expect(open(result.current).canSave).toBe(true)
    await act(async () => {
      await open(result.current).save()
    })
    const saved = await gateway.getSeason(2026)
    expect(isNamed(lineupOf(saved.rounds.find((r) => r.round === 21)!, 'alex'))).toBe(true)
    expect(saved.audit[0]).toMatchObject({ action: 'lineup', detail: 'Alex: team named for round 21' })
    expect(open(result.current).status).toMatch(/is in/)
  })
})
