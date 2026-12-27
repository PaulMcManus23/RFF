import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  afterEach(() => useAuthStore.getState().signOut())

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
    expect(vm.starters.rows.flatMap((r) => r.slots).map((s) => s.value)).toEqual(expected)
    expect(vm.canSave).toBe(false)
  })

  it('saves the team through the gateway', async () => {
    const { result, act, gateway } = await renderWithLeague(() => useMyTeam())
    await expect.poll(() => result.current.ready).toBe(true)
    // Fill any starter left blank, then change an emergency.
    for (const i of open(result.current).starters.rows.flatMap((r) => r.slots).keys()) {
      const slot = open(result.current).starters.rows.flatMap((r) => r.slots)[i]
      if (!slot.value) await act(() => slot.onChange(slot.options.find((o) => !o.disabled)!.value))
    }
    const emergency = open(result.current).emergencies.slots[0]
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

  it("doesn't undo a team someone else named first, until asked again", async () => {
    const error = vi.spyOn(toast, 'error')
    const { result, act, gateway } = await renderWithLeague(() => useMyTeam())
    await expect.poll(() => result.current.ready).toBe(true)
    const starters = () => open(result.current).starters.rows.flatMap((r) => r.slots)
    const values = () => [...starters(), ...open(result.current).emergencies.slots].map((s) => s.value)
    const team = () => values().map((v) => (v ? { player: v.split('|')[0], club: v.split('|')[1] } : null))
    for (const i of starters().keys()) {
      const slot = starters()[i]
      if (!slot.value) await act(() => slot.onChange(slot.options.find((o) => !o.disabled)!.value))
    }
    // The same coach names a team on another device.
    const theirs = team()
    await gateway.submitLineup(2026, { round: 21, coachId: 'alex', picks: theirs, was: [] })
    const [first, second] = starters()
    await act(() => first.onChange(''))
    await act(() => starters()[1].onChange(first.value))
    await act(() => starters()[0].onChange(second.value))
    const mine = team()
    const named = async () => lineupOf((await gateway.getSeason(2026)).rounds.find((r) => r.round === 21)!, 'alex')!.map((s) => s.player)

    await act(() => open(result.current).save())
    expect(error).toHaveBeenLastCalledWith(expect.stringContaining('was changed while you had it open'))
    expect(await named()).toEqual(theirs.map((p) => p?.player ?? ''))
    expect(team()).toEqual(mine)

    await act(() => open(result.current).save())
    expect(await named()).toEqual(mine.map((p) => p?.player ?? ''))
  })

  describe('for an admin', () => {
    beforeEach(() => useAuthStore.getState().signIn({ coachId: 'alex', name: 'Alex', isAdmin: true, token: 'preview' }))

    it('names another coach’s team', async () => {
      const { result, act, gateway } = await renderWithLeague(() => useMyTeam())
      await expect.poll(() => result.current.ready).toBe(true)
      const picker = open(result.current).coachPicker!
      expect(picker.value).toBe('alex')
      expect(picker.options.find((o) => o.value === 'alex')?.label).toBe('Alex (you)')

      await act(() => picker.onChange('billie'))
      const vm = open(result.current)
      expect(vm.title).toBe("Billie's team")
      expect(vm.status).toBe("Billie's team for Round 21 is in. It can be changed until the round starts.")
      // A player named before leaving Billie's list starts blank, rather than breaking the save.
      for (const slot of [...vm.starters.rows.flatMap((r) => r.slots), ...vm.emergencies.slots]) expect(['', ...slot.options.map((o) => o.value)]).toContain(slot.value)
      for (const slot of vm.starters.rows.flatMap((r) => r.slots)) {
        const current = open(result.current).starters.rows.flatMap((r) => r.slots).find((s) => s.key === slot.key)!
        if (!current.value) await act(() => current.onChange(current.options.find((o) => !o.disabled)!.value))
      }
      const emergency = open(result.current).emergencies.slots[0]
      await act(() => emergency.onChange(emergency.options.find((o) => !o.disabled && o.value !== emergency.value)!.value))
      await act(async () => {
        await open(result.current).save()
      })
      const saved = await gateway.getSeason(2026)
      expect(isNamed(lineupOf(saved.rounds.find((r) => r.round === 21)!, 'billie'))).toBe(true)
      expect(saved.audit[0]).toMatchObject({ action: 'lineup', detail: 'Billie: team named for round 21' })
    })

    it('can still name a team after the lockout, as an override', async () => {
      const { result, act, gateway } = await renderWithLeague(() => useMyTeam(), { season: withLockout('2000-03-12T08:40:00.000Z') })
      await expect.poll(() => result.current.ready).toBe(true)
      const vm = open(result.current)
      expect(vm.override).toBe(true)
      expect(vm.status).toMatch(/has locked\. As an admin you can still change this team until its scores go in\.$/)

      const emergency = vm.emergencies.slots[0]
      await act(() => emergency.onChange(emergency.options.find((o) => !o.disabled && o.value !== emergency.value)!.value))
      for (const slot of open(result.current).starters.rows.flatMap((r) => r.slots)) {
        const current = open(result.current).starters.rows.flatMap((r) => r.slots).find((s) => s.key === slot.key)!
        if (!current.value) await act(() => current.onChange(current.options.find((o) => !o.disabled)!.value))
      }
      await act(async () => {
        await open(result.current).save()
      })
      expect((await gateway.getSeason(2026)).audit[0].detail).toBe('Alex: team named for round 21 (admin override)')
    })
  })

  it('lays the starters out a position to a row', async () => {
    const { result } = await renderWithLeague(() => useMyTeam())
    await expect.poll(() => result.current.ready).toBe(true)
    const rows = open(result.current).starters.rows
    expect(rows.map((r) => [r.title, r.width, r.columns, r.slots.length])).toEqual([
      ['Forwards', 'full', 3, 3],
      ['Midfielders', 'full', 3, 3],
      ['Tackler', 'half', 1, 1],
      ['Ruck', 'half', 1, 1],
    ])
    expect(rows[0].slots.map((s) => s.label)).toEqual(['Forward 1', 'Forward 2', 'Forward 3'])
    expect(rows[0].rule).toBe('6 per goal, 1 per behind')
  })

  it('gives a coach no choice of coach or round', async () => {
    const { result } = await renderWithLeague(() => useMyTeam())
    await expect.poll(() => result.current.ready).toBe(true)
    expect(open(result.current)).toMatchObject({ coachPicker: null, roundPicker: null })
  })

  describe('opened from a round', () => {
    // Round 22 takes teams too, once its scores are gone.
    const twoOpen = {
      rounds: demoSeason.rounds.map((r) => (r.round === 22 ? { ...r, matches: demoSeason.rounds.find((x) => x.round === 21)!.matches } : r)),
    }
    const opened = async (address: string) => {
      const { result } = await renderWithLeague(() => useMyTeam(), { address, season: twoOpen })
      await expect.poll(() => result.current.ready).toBe(true)
      const { title, description } = open(result.current)
      return `${title}: ${description.split(' · ')[0]}`
    }

    it('is the coach’s own team for that round', async () => {
      expect(await opened('/my-team?coach=alex&round=22')).toBe('My team: Finals week 1, 2026')
      expect(await opened('/my-team')).toBe('My team: Round 21, 2026')
    })

    it('never shows a coach someone else’s team', async () => {
      expect(await opened('/my-team?coach=billie&round=22')).toBe('My team: Finals week 1, 2026')
    })

    it('is any coach’s team for an admin, or their own if there’s no such coach', async () => {
      useAuthStore.getState().signIn({ coachId: 'alex', name: 'Alex', isAdmin: true, token: 'preview' })
      expect(await opened('/my-team?coach=billie&round=22')).toBe("Billie's team: Finals week 1, 2026")
      expect(await opened('/my-team?coach=nobody')).toBe('My team: Round 21, 2026')
    })
  })
})
