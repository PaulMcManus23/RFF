import { act } from 'react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { createDemoGateway, demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { useSeasonSetup } from './use-season-setup'

const ready = (vm: ReturnType<typeof useSeasonSetup>) => {
  if (!vm.ready) throw new Error('not ready')
  return vm
}

async function setup(gateway = createDemoGateway()) {
  const rendered = await renderWithLeague(useSeasonSetup, { gateway })
  await expect.poll(() => rendered.result.current.ready).toBe(true)
  return { ...rendered, vm: () => ready(rendered.result.current) }
}

describe('season setup', () => {
  it('previews the money as the rules change, rounding prizes as the API does', async () => {
    // Demo: 8 coaches at $125, 21 regular rounds at $10 a SOW.
    const { vm } = await setup()
    expect(vm().money.summary).toBe('Pool $1,000 · prize pool $790 after 21 SOWs')
    expect(vm().money.prizes).toBe('$474 · $237 · $79')

    act(() => vm().money.setEntryFee(30))
    // 8 × $30 less $210 is $30; 35% of $30 is $10.50, which rounds up.
    act(() => vm().money.shares[0].set(35))
    act(() => vm().money.shares[1].set(35))
    act(() => vm().money.shares[2].set(30))
    expect(vm().money.summary).toBe('Pool $240 · prize pool $30 after 21 SOWs')
    expect(vm().money.prizes).toBe('$11 · $11 · $9')
    expect(vm().money.splitError).toBeNull()
    expect(vm().canSave).toBe(true)
  })

  it("won't save a prize split that isn't 100%", async () => {
    const { vm } = await setup()
    expect(vm().canSave).toBe(false)

    act(() => vm().money.shares[0].set(50))

    expect(vm().money.splitError).toBe('Adds up to 90%, needs 100%')
    expect(vm().canSave).toBe(false)
  })

  it('builds the team from position counts, with or without emergencies', async () => {
    const { vm } = await setup()
    expect(vm().teams.size).toBe('12 players named each round.')

    act(() => vm().teams.positions.find((p) => p.id === 'pos-F')!.set(4))
    expect(vm().settings.slots).toEqual(['F', 'F', 'F', 'F', 'M', 'M', 'M', 'T', 'R', 'EF', 'EM', 'ET', 'ER'])

    act(() => vm().teams.setEmergencies(false))
    expect(vm().teams.emergencies).toBe(false)
    expect(vm().teams.size).toBe('9 players named each round.')
  })

  it('saves the settings and status, and keeps the edits when the save fails', async () => {
    const success = vi.spyOn(toast, 'success')
    const error = vi.spyOn(toast, 'error')
    const gateway = createDemoGateway()
    const saveSettings = vi.spyOn(gateway, 'saveSettings')
    const { vm } = await setup(gateway)

    act(() => vm().ladder.setWin(6))
    act(() => vm().status.set('finals'))
    await act(() => vm().save())

    expect(saveSettings).toHaveBeenLastCalledWith(2026, expect.objectContaining({ pointsWin: 6 }), 'finals', { settings: demoSeason.settings, status: 'in-season' })
    expect(success).toHaveBeenLastCalledWith('Season settings saved.')
    await expect.poll(() => vm().season.settings.pointsWin).toBe(6)
    expect(vm().canSave).toBe(false)

    saveSettings.mockRejectedValueOnce(new Error('No.'))
    act(() => vm().ladder.setWin(8))
    await act(() => vm().save())
    expect(error).toHaveBeenLastCalledWith('No.')
    expect(vm().settings.pointsWin).toBe(8)
    expect(vm().canSave).toBe(true)
  })

  it("keeps another admin's change to a different setting", async () => {
    const { vm, gateway } = await setup()
    const { settings, status } = demoSeason
    act(() => vm().ladder.setWin(6))
    await gateway.saveSettings(2026, { ...settings, entryFee: 75 }, status, { settings, status })

    await act(() => vm().save())

    expect((await gateway.getSeason(2026)).settings).toMatchObject({ pointsWin: 6, entryFee: 75 })
  })

  it('says when another admin changed the same setting, and saves over it only when asked again', async () => {
    const error = vi.spyOn(toast, 'error')
    const { vm, gateway } = await setup()
    const { settings, status } = demoSeason
    act(() => vm().money.setEntryFee(80))
    await gateway.saveSettings(2026, { ...settings, entryFee: 75, pointsWin: 6 }, status, { settings, status })

    await act(() => vm().save())
    expect(error).toHaveBeenLastCalledWith(expect.stringContaining('entry fee'))
    expect((await gateway.getSeason(2026)).settings.entryFee).toBe(75)
    expect(vm().settings).toMatchObject({ entryFee: 80, pointsWin: 6 })

    await act(() => vm().save())
    expect((await gateway.getSeason(2026)).settings).toMatchObject({ entryFee: 80, pointsWin: 6 })
  })
})
