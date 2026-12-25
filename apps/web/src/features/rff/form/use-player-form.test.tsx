import { act } from 'react'
import { createDemoGateway, demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { byLastName } from '@/lib/rff/player-name'
import { useFormStore } from '@/stores/form-store'
import { useAvailablePlayers } from '../lists/use-available-players'
import { useFormDialog } from './use-form-dialog'

const player = (id: number) => demoSeason.players.find((p) => p.aflId === id)!
const nobody = Object.fromEntries(demoSeason.coaches.map((c) => [c.id, []]))
const season = { ...demoSeason, lists: nobody }
const [one, two, three] = demoSeason.players
  .filter((p) => p.aflId !== undefined)
  .map((p) => p.aflId!)

const line = (aflId: number, games: number, tackles: number) => ({
  aflId,
  games,
  total: { tackles: tackles * games },
  recentGames: Math.min(5, games),
  recent: { tackles: tackles * Math.min(5, games) },
  before: { games: 10, total: { tackles: 60 } },
})
const gateway = () => ({
  ...createDemoGateway(),
  getPlayerForm: async () => ({
    year: 2025,
    rounds: 20,
    players: [line(one, 20, 5), line(two, 8, 9), line(three, 12, 7)],
  }),
})

describe('player form on a list', () => {
  beforeEach(() => useFormStore.setState({ minimum: null }))

  const open = async (g = gateway()) => {
    const { result } = await renderWithLeague(
      () => useAvailablePlayers(season),
      { gateway: g }
    )
    await vi.waitFor(() =>
      expect(result.current.form.note ?? result.current.form.error).toBeTruthy()
    )
    return result
  }

  it('puts the best at a position first, once they have enough games', async () => {
    const vm = await open()
    expect(vm.current.form.note).toContain(
      '2025 points a game, at 2026 scoring'
    )
    await act(() => vm.current.form.sort.onChange('T'))
    expect(vm.current.shown.slice(0, 3).map((p) => p.aflId)).toEqual([
      three,
      one,
      two,
    ])
    expect(vm.current.form.of(player(two))).toMatchObject({
      games: '8 games, unranked',
      recent: 'last 5: 36',
    })
  })

  it('lists players by last name, not by club, when sorted by name', async () => {
    const vm = await open()
    const names = vm.current.shown.map((p) => p.player)
    expect(names).toEqual(
      [...season.players]
        .sort(byLastName)
        .slice(0, names.length)
        .map((p) => p.player)
    )
  })

  it("uses and remembers a coach's own minimum", async () => {
    const vm = await open()
    expect(vm.current.form.minimum.value).toBe('10')
    await act(() => vm.current.form.sort.onChange('T'))
    await act(() => vm.current.form.minimum.onChange('5'))
    expect(vm.current.shown[0].aflId).toBe(two)
    expect(localStorage.getItem('rff.form-minimum-games')).toBe('5')
  })

  it('says why a player has no figures', async () => {
    const vm = await open()
    const [unlinked, linked] = [
      demoSeason.players.find((p) => p.aflId === undefined)!,
      player(demoSeason.players[5].aflId!),
    ]
    expect(vm.current.form.of(linked)).toEqual({
      missing: 'No AFL games in 2025',
    })
    expect(vm.current.form.of(unlinked)).toEqual({
      missing: 'Not linked to the AFL yet',
    })
  })

  it('leaves the list alone when there are no stats, or they fail to load', async () => {
    const down = {
      ...gateway(),
      getPlayerForm: () => Promise.reject(new Error('No answer.')),
    }
    const vm = await open(down)
    expect(vm.current.form.error).toBe("Couldn't load players' form.")
    expect(vm.current.shown.length).toBeGreaterThan(0)
    expect(vm.current.form.of(player(one))).toBeNull()
  })

  it("shows a player's season round by round", async () => {
    const g = {
      ...gateway(),
      getPlayerSeason: async () => ({
        year: 2025,
        rounds: [
          { round: 0, stats: { tackles: 10 } },
          { round: 1 },
          { round: 2, stats: { tackles: 5, goals: 1 } },
        ],
      }),
    }
    const { result } = await renderWithLeague(
      () => {
        const list = useAvailablePlayers(season)
        return { list, info: list.form.dialog }
      },
      { gateway: g }
    )
    await vi.waitFor(() =>
      expect(result.current.list.form.available).toBe(true)
    )
    await act(() => {
      const row = result.current.list.form.of(player(one))
      if (row && row.missing === null) row.open()
    })
    const info = result.current.info!
    const { result: dialog } = await renderWithLeague(
      () => useFormDialog(info),
      { gateway: g }
    )
    await vi.waitFor(() => expect(dialog.current.chart).toBeTruthy())

    expect(dialog.current.tiles[2]).toMatchObject({
      average: '20.0',
      rank: '#2 of 2',
      change: '−4.0 on 2024',
    })
    await act(() => dialog.current.tiles[2].choose())
    expect(dialog.current.chart!.readout).toBe(
      'Opening Round: 40 points (10 tackles)'
    )
    expect(dialog.current.chart!.bars[1].label).toBe("Round 1: didn't play")
    await act(() => dialog.current.chart!.bars[2].pick())
    expect(dialog.current.chart!.readout).toBe('Round 2: 20 points (5 tackles)')
  })
})
