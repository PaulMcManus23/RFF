import { demoByePlanning, demoDraftSeason, demoSetupSeason } from '@/test-fixtures/demo-draft'
import { createDemoGateway } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { beforeEach, describe, expect, it } from 'vitest'
import { useAuthStore } from '@/stores/auth-store'
import { useDraftDrawerStore } from '@/stores/draft-drawer-store'
import { useFullScreenStore } from '@/stores/full-screen-store'
import { useJottingOutbox } from '@/stores/jotting-outbox-store'
import { draftState } from '@/lib/rff/draft'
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
    expect(ready(result.current).board).toBeNull()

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
    expect(vm.board!.rows[0].cells[0].onClock).toBe(true)
  })

  it('tells a coach which picks they have before the draft opens, once the order is set', async () => {
    signIn('casey', false)
    const { result, act, gateway, client } = await render(demoSetupSeason())
    const description = () => ready(result.current).description
    const snake = 'Snake order: 1 to 8, then 8 to 1. 20 rounds once the draft opens.'
    expect(description()).toBe(`The draft order isn't set yet. ${snake}`)

    const ids = ready(result.current).season.coaches.map((c) => c.id)
    await gateway.setDraftOrder(2026, ids, ids)
    await act(() => client.invalidateQueries({ queryKey: ['season'] }))
    await expect.poll(description).toBe(`You have pick 3, then 14 and 19. ${snake}`)

    // Someone who isn't coaching has none.
    await act(() => signIn('nobody', true))
    expect(description()).toBe(snake)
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

  it("doesn't take a coach's next pick when someone else makes this one first", async () => {
    // The last pick of round 1: in a snake draft the same coach has the next one too.
    const { result, act, gateway } = await render(demoDraftSeason(7, 3))
    const [mine, theirs] = availablePlayers(ready(result.current).season)
    await act(() => ready(result.current).confirm.choose(mine))
    const { coachId } = draftState(await gateway.getSeason(2026)).next!
    await gateway.makePick(2026, { coachId, player: theirs, overall: 8 })

    await act(async () => {
      await ready(result.current).confirm.submit()
    })

    expect(ready(result.current).confirm.error).toBe("Someone else changed the draft: it's up to pick 9, not 8. Check it, then pick again.")
    const { picks, next } = draftState(await gateway.getSeason(2026))
    expect([picks.length, next?.coachId]).toEqual([8, coachId])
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

  it('undoes only the pick it was asked about', async () => {
    const { result, act, gateway } = await render(demoDraftSeason(2, 3))
    await act(() => ready(result.current).undo!.setOpen(true))
    const asked = ready(result.current).undo!.label
    // Another admin takes it back first.
    const last = draftState(await gateway.getSeason(2026)).picks.slice(-1)[0]
    await gateway.undoPick(2026, last)

    await act(async () => {
      await ready(result.current).undo!.confirm()
    })

    expect(draftState(await gateway.getSeason(2026)).picks).toHaveLength(1)
    expect(ready(result.current).undo).toMatchObject({ label: asked, open: true })
    await act(() => ready(result.current).undo!.setOpen(false))
    expect(ready(result.current).undo?.label).toBe('Undo pick 1')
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

  it('brings the sidebar and header back when the page is left', async () => {
    const { result, act, unmount } = await render()
    await act(() => ready(result.current).fullScreen.toggle())
    expect(useFullScreenStore.getState().on).toBe(true)
    await unmount()
    expect(useFullScreenStore.getState().on).toBe(false)
  })

  it('offers no reset to a coach', async () => {
    signIn('casey', false)
    const { result } = await render(demoDraftSeason(2, 3))
    expect(ready(result.current).reset).toBeNull()
  })

  describe('personal view', () => {
    beforeEach(() => {
      sessionStorage.removeItem('rff.jotting-outbox')
      useJottingOutbox.setState({ boxes: {} })
      localStorage.removeItem('rff.draft-drawers')
      useDraftDrawerStore.setState({
        sides: { wishes: 'right', players: 'right' },
      })
    })

    /** The draft page with the personal view on and its list fetched. */
    async function renderPersonal(season?: Parameters<typeof render>[0]) {
      const r = await render(season)
      await r.act(() => ready(r.result.current).personal!.toggle())
      await expect
        .poll(() => ready(r.result.current).personal!.ready)
        .toBe(true)
      return r
    }

    it("shows another device's changes when it's opened again", async () => {
      const { result, act, gateway } = await renderPersonal()
      const personal = () => ready(result.current).personal!
      const [player] = availablePlayers(ready(result.current).season)
      await act(() => personal().toggle())
      await gateway.saveJottings(2026, 'alex', [
        { ...player, wished: true, rank: 1 },
      ])
      await act(() => personal().toggle())
      await expect
        .poll(() => personal().wishes.available.map((w) => w.player))
        .toEqual([player.player])
    })

    it('starts off, and is only for people coaching this season', async () => {
      const { result } = await render()
      expect(ready(result.current).personal?.open).toBe(false)
      signIn('nobody', true)
      await expect.poll(() => ready(result.current).personal).toBeNull()
    })

    it('is what the page is for before the draft opens, and off once it does', async () => {
      const { result, act, gateway } = await render(demoSetupSeason(3))
      const vm = () => ready(result.current)
      expect(vm().board).toBeNull()
      expect(vm().personal).toMatchObject({ open: true, optional: false })
      expect(vm().canSpectate).toBe(false)
      expect(vm().planning?.players.note).toBe('Star players for your wish list.')
      await expect.poll(() => vm().personal!.ready).toBe(true)
      expect(vm().personal!.wishesLabel).toBe('Wish list')
      const [player] = availablePlayers(vm().season)
      await act(() => vm().personal!.wishes.toggle(player))
      expect(vm().personal!.wishes.available).toMatchObject([{ player: player.player, detail: player.club }])
      expect(vm().personal!.wishes.summary).toBe('1 player.')
      expect(vm().personal!.wishesLabel).toBe('Wish list (1)')
      await expect.poll(() => gateway.getJottings(2026, 'alex'), { timeout: 3000 }).toHaveLength(1)

      await act(async () => {
        await vm().openDraft()
      })

      await expect.poll(() => vm().season.status).toBe('drafting')
      expect(vm().board).not.toBeNull()
      expect(vm().planning).toBeNull()
      expect(vm().personal).toMatchObject({ open: false, optional: true })
      expect(vm().canSpectate).toBe(true)
    })

    it('shows someone who isn’t coaching only the players before the draft opens', async () => {
      signIn('nobody', true)
      const { result } = await render(demoSetupSeason(3))
      expect(ready(result.current)).toMatchObject({
        board: null,
        personal: null,
        planning: { players: { note: "The draft hasn't opened yet." } },
      })
    })

    it('closes the drawers without turning the personal view off', async () => {
      const { result, act } = await render()
      const personal = () => ready(result.current).personal!
      await act(() => personal().toggle())
      expect(personal().drawers.hidden).toBeNull()
      await act(() => personal().drawers.right!.close())
      expect(personal().open).toBe(true)
      expect(personal().drawers.right).toBeNull()
      expect(personal().drawers.sheet.open).toBe(false)
      expect(personal().drawers.hidden).toBe('Wish list and My players')
      await act(() => personal().drawers.show())
      expect(personal().drawers.right).not.toBeNull()
    })

    it('shows the rounds AFL byes leave short, going by the positions tagged', async () => {
      const { season, jottings } = demoByePlanning()
      const { result, act } = await renderWithLeague(() => useDraftPage(), {
        gateway: createDemoGateway(season, { jottings }),
      })
      await expect.poll(() => result.current.ready).toBe(true)
      await act(() => ready(result.current).personal!.toggle())
      const byes = () => ready(result.current).personal!.positions.byes
      await expect.poll(() => byes().rounds.map((r) => [r.label, r.short])).toEqual([
        ['R12', 'F 2/3'],
        ['R13', 'R 0/1'],
        ['R21', null],
      ])
      expect(byes().rounds[0]).toMatchObject({
        name: 'AFL round 12 byes: short at forward (2 for 3 spots)',
        clubs: 'Adelaide, Collingwood, Geelong and Sydney',
        off: 'Yours: Jack Hollis (F), Riley Sutton (F, M), Finn Nolan (T) and Ollie Merritt',
        shortages: 'Short at forward (2 for 3 spots)',
      })
      expect(byes().rounds[2]).toMatchObject({ name: 'AFL round 21 byes', off: null, shortages: '' })

      // Tagging another ruck covers the round.
      const spare = ready(result.current).personal!.positions.players.find((p) => p.player === 'Ollie Merritt')!
      await act(() => spare.tags.find((t) => t.code === 'R')!.toggle())
      expect(byes().rounds[1].short).toBeNull()
    })

    it('says when the byes aren’t in', async () => {
      const { result, act } = await render()
      await act(() => ready(result.current).personal!.toggle())
      expect(ready(result.current).personal!.positions.byes).toMatchObject({
        rounds: [],
        help: expect.stringMatching(/aren’t in yet/),
      })
    })

    it('pins each tab to a side, and remembers it', async () => {
      const { result, act } = await render()
      const drawers = () => ready(result.current).personal!.drawers
      expect(drawers().left).toBeNull()
      expect(drawers().right).toMatchObject({ active: 'wishes' })

      await act(() => drawers().right!.pin.run())
      expect(drawers().left).toMatchObject({ active: 'wishes' })
      expect(drawers().right).toMatchObject({ active: 'players' })
      expect(localStorage.getItem('rff.draft-drawers')).toContain(
        '"wishes":"left"'
      )

      // Joining a closed drawer opens it, with the tab that moved in front.
      await act(() => drawers().left!.close())
      expect(drawers().hidden).toBe('Wish list')
      await act(() => drawers().right!.pin.run())
      expect(drawers().left).toMatchObject({ active: 'players' })
      expect(drawers().left!.tabs).toHaveLength(2)
      expect(drawers().right).toBeNull()
    })

    it('shows the positions a pick could fill on the board only while it is on', async () => {
      const { result, act, gateway } = await renderPersonal(
        demoDraftSeason(2, 3)
      )
      const personal = () => ready(result.current).personal!
      const cell = () => ready(result.current).board!.rows[0].cells[0]
      expect(personal().positions.players).toHaveLength(1)
      expect(cell().tags).toBeUndefined()

      await act(() => personal().positions.players[0].tags[1].toggle())
      await act(() => personal().positions.players[0].tags[0].toggle())

      expect(cell().tags).toBe('Forward, Midfield')
      expect(personal().positions.coverage.map((c) => c.label)).toEqual([
        'F 1/3',
        'M 1/3',
        'T 0/1',
        'R 0/1',
      ])
      expect(JSON.stringify(await gateway.getSeason(2026))).not.toContain(
        'position'
      )
      await act(() => personal().toggle())
      expect(cell().tags).toBeUndefined()
    })

    it('filters the wish list by the positions players are tagged with', async () => {
      const { result, act } = await renderPersonal()
      const wishes = () => ready(result.current).personal!.wishes
      expect(wishes().filters).toBeNull()
      const three = availablePlayers(ready(result.current).season).slice(0, 3)
      for (const p of three) await act(() => wishes().toggle(p))
      await act(() => wishes().available[1].tags[0].toggle())
      await act(() => wishes().available[2].tags[3].toggle())
      const ranks = () => wishes().available.map((w) => w.rank)
      const filter = (i: number) => act(() => wishes().filters!.positions[i].toggle())
      const smokies = () => act(() => wishes().filters!.smokies[0].toggle())

      await filter(0)
      expect(ranks()).toEqual([2])
      await filter(3)
      expect(ranks()).toEqual([2, 3])
      // Moving within what's shown moves them in the whole list.
      await act(() =>
        wishes().move(wishes().available[1].key, wishes().available[0].key)
      )
      expect(wishes().available.map((w) => w.player)).toEqual([
        three[2].player,
        three[1].player,
      ])
      await act(() => wishes().clearFilter!())
      expect(ranks()).toEqual([1, 2, 3])
      expect(wishes().available[0].player).toBe(three[0].player)

      await filter(1)
      expect(ranks()).toEqual([])
      expect(wishes().noMatches).toBe('Nobody on your wish list is tagged M.')

      // S marks a smokie, and narrows whatever the positions leave.
      await act(() => wishes().clearFilter!())
      expect(
        wishes()
          .available[0].tags.map((t) => t.code)
          .join('')
      ).toBe('FMTRS')
      await act(() => wishes().available[0].tags[4].toggle())
      await act(() => wishes().available[1].tags[4].toggle())
      await smokies()
      expect(ranks()).toEqual([1, 2])
      expect(wishes().available[0].tags[4].on).toBe(true)
      await filter(0)
      await filter(3)
      expect(ranks()).toEqual([2])
      await filter(3)
      await filter(1)
      expect(wishes().noMatches).toBe('No smokie on your wish list is tagged F or M.')
      await smokies()
      expect(ranks()).toEqual([3])
    })

    it('keeps a wish list for the coach and drafts from it', async () => {
      const { result, act, gateway } = await renderPersonal()
      const wishes = () => ready(result.current).personal!.wishes
      const [first, second] = availablePlayers(ready(result.current).season)
      await act(() => wishes().toggle(first))
      await act(() => wishes().toggle(second))
      await act(() =>
        wishes().move(wishes().available[1].key, wishes().available[0].key)
      )
      await act(() => wishes().available[0].setNote('Must have'))
      await act(() => wishes().available[0].tags[1].toggle())
      expect(wishes().available.map((w) => w.player)).toEqual([
        second.player,
        first.player,
      ])
      expect(ready(result.current).personal!.saved).toBe('Saving…')
      await expect
        .poll(() => ready(result.current).personal!.saved, { timeout: 3000 })
        .toBe('Saved to your account.')
      expect(await gateway.getJottings(2026, 'alex')).toMatchObject([
        { player: second.player, note: 'Must have', positions: ['M'] },
        { player: first.player },
      ])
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
      })
      expect(wishes().taken[0].detail).toContain('On your list')
      expect(wishes().taken[0].note).toBe('Must have')
      // The note and tags follow a player from the wish list to My players.
      const mine = () => ready(result.current).personal!.positions.players[0]
      expect(mine()).toMatchObject({ player: second.player, note: 'Must have' })
      const on = () =>
        mine()
          .tags.filter((t) => t.on)
          .map((t) => t.code)
      expect(mine().tags.map((t) => t.code)).toEqual(['F', 'M', 'T', 'R'])
      expect(on()).toEqual(['M'])
      await act(() => mine().tags[0].toggle())
      expect(on()).toEqual(['F', 'M'])
      await act(() => mine().tags[1].toggle())
      expect(on()).toEqual(['F'])
      expect(wishes().summary).toBe('1 of 2 still available.')
      // Billie's pick now: an admin could make it, but not from their own wish list.
      expect(ready(result.current).canPickWish).toBe(false)
    })
  })
})
