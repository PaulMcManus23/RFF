import { demoDraftSeason, demoSetupSeason } from '@/test-fixtures/demo-draft'
import { createDemoGateway } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { beforeEach, describe, expect, it } from 'vitest'
import { useAuthStore } from '@/stores/auth-store'
import { useWishListStore } from '@/stores/wish-list-store'
import { availablePlayers } from '@/lib/rff/list-rules'
import { useDraftPage } from './use-draft-page'

const signIn = (coachId: string, isAdmin: boolean) =>
  useAuthStore.setState({
    session: { coachId, name: coachId, isAdmin, token: 'test' },
  })

async function render(season = demoDraftSeason(0, 3)) {
  const r = await renderWithLeague(() => useDraftPage(), {
    gateway: createDemoGateway(season),
  })
  await expect.poll(() => r.result.current.ready).toBe(true)
  return r
}

const ready = <T extends { ready: boolean }>(vm: T) =>
  vm as Extract<T, { ready: true }>

describe('useDraftPage', () => {
  beforeEach(() => signIn('alex', true))

  it('lets an admin open the draft, putting the first pick on the clock', async () => {
    const { result, act } = await render(demoSetupSeason(3))
    expect(ready(result.current).canOpen).toBe(true)
    expect(ready(result.current).clock).toBeNull()

    await act(async () => {
      await ready(result.current).openDraft()
    })

    const vm = ready(result.current)
    expect(vm.season.status).toBe('drafting')
    expect(vm.clock).toMatchObject({
      overall: 1,
      mine: true,
      heading: 'Your pick',
    })
    expect(vm.description).toBe("Pick 1 of 24, round 1. You're on the clock.")
    expect(vm.rows[0].cells[0].onClock).toBe(true)
  })

  it('shows a coach who is waiting when their next pick comes', async () => {
    signIn('casey', false)
    const { result } = await render()

    const vm = ready(result.current)
    expect(vm.clock).toMatchObject({
      heading: 'Waiting for Alex',
      canPick: false,
      note: 'Pick 1, round 1. Your next pick is #3, in 2 picks.',
    })
    expect(vm.canOpen).toBe(false)
    expect(vm.undo).toBeNull()
  })

  it('confirms and saves a pick, then moves the clock on', async () => {
    const { result, act, gateway } = await render()
    const player = availablePlayers(ready(result.current).season)[0]

    await act(() => ready(result.current).confirm.choose(player))
    expect(ready(result.current).confirm.title).toBe(`Draft ${player.player}?`)
    await act(async () => {
      await ready(result.current).confirm.submit()
    })

    const saved = await gateway.getSeason(2026)
    expect(saved.lists.alex).toEqual([
      { pick: '1', player: player.player, club: player.club, change: false },
    ])
    expect(saved.audit[0]).toMatchObject({ by: 'Alex', action: 'draft' })
    expect(ready(result.current).confirm.player).toBeNull()
    expect(ready(result.current).clock).toMatchObject({
      overall: 2,
      heading: 'Picking for Billie',
    })
  })

  it('lets an admin undo the last pick', async () => {
    const { result, act } = await render(demoDraftSeason(2, 3))
    expect(ready(result.current).undo?.label).toBe('Undo pick 2')

    await act(async () => {
      await ready(result.current).undo!.confirm()
    })

    expect(ready(result.current).progress.made).toBe(1)
    expect(ready(result.current).clock?.overall).toBe(2)
  })
  it('lets an admin reset the draft back to setting up', async () => {
    const { result, act } = await render(demoDraftSeason(2, 3))
    expect(ready(result.current).reset?.description).toMatch(
      /^Every pick is cleared \(2\)/
    )

    await act(async () => {
      await ready(result.current).reset!.confirm()
    })

    expect(ready(result.current).season.status).toBe('setup')
    expect(ready(result.current).progress.made).toBe(0)
    expect(ready(result.current).reset).toBeNull()
  })

  it('lets an admin close an open draft that has no picks', async () => {
    const { result, act } = await render(demoDraftSeason(0, 3))
    expect(ready(result.current).undo).toBeNull()
    expect(ready(result.current).reset?.description).toMatch(
      /^No picks have been made\. The draft closes/
    )

    await act(async () => {
      await ready(result.current).reset!.confirm()
    })

    expect(ready(result.current).season.status).toBe('setup')
    expect(ready(result.current).canOpen).toBe(true)
  })

  it('offers no reset to a coach', async () => {
    signIn('casey', false)
    const { result } = await render(demoDraftSeason(2, 3))
    expect(ready(result.current).reset).toBeNull()
  })

  describe('personal view', () => {
    beforeEach(() => {
      localStorage.removeItem('rff.wish-lists')
      useWishListStore.setState({ lists: {} })
    })

    it('starts off, and is only for people coaching this season', async () => {
      const { result } = await render()
      expect(ready(result.current).personal?.open).toBe(false)
      signIn('nobody', true)
      await expect.poll(() => ready(result.current).personal).toBeNull()
    })

    it('saves a planned position, shown on the board only while it is on', async () => {
      const { result, act, gateway } = await render(demoDraftSeason(2, 3))
      const personal = () => ready(result.current).personal!
      const cell = () => ready(result.current).rows[0].cells[0]
      await act(() => personal().toggle())
      await expect.poll(() => personal().positions.ready).toBe(true)
      expect(personal().positions.players).toHaveLength(1)

      await act(async () => {
        await personal().positions.players[0].choose('F')
      })

      expect(cell().planned).toBe('Forward')
      expect(personal().positions.coverage[0].label).toBe('F 1/3')
      expect(await gateway.getPlan(2026)).toHaveLength(1)
      expect(JSON.stringify(await gateway.getSeason(2026))).not.toContain(
        'position'
      )
      await act(() => personal().toggle())
      expect(cell().planned).toBeUndefined()
    })

    it('keeps a wish list in the browser and drafts from it', async () => {
      const { result, act } = await render()
      const wishes = () => ready(result.current).personal!.wishes
      const [first, second] = availablePlayers(ready(result.current).season)
      await act(() => wishes().toggle(first))
      await act(() => wishes().toggle(second))
      await act(() => wishes().available[1].moveUp!())
      await act(() => wishes().available[0].setNote('Must have'))
      expect(wishes().available.map((w) => w.player)).toEqual([
        second.player,
        first.player,
      ])
      expect(localStorage.getItem('rff.wish-lists')).toContain('Must have')
      expect(ready(result.current).canPickWish).toBe(true)

      await act(() =>
        ready(result.current).confirm.choose(wishes().available[0].pick)
      )
      await act(async () => {
        await ready(result.current).confirm.submit()
      })

      expect(wishes().available.map((w) => w.player)).toEqual([first.player])
      expect(wishes().available[0]).toMatchObject({
        rank: 1,
        moveUp: null,
        moveDown: null,
      })
      expect(wishes().taken[0].detail).toContain('On your list')
      expect(wishes().taken[0].note).toBe('Must have')
      expect(wishes().summary).toBe('1 of 2 still available.')
      // Billie's pick now: an admin could make it, but not from their own wish list.
      expect(ready(result.current).canPickWish).toBe(false)
    })
  })
})
