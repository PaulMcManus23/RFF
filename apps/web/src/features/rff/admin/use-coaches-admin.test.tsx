import { act } from 'react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { demoSetupSeason } from '@/test-fixtures/demo-draft'
import { createDemoGateway, demoSeason } from '@/test-fixtures/demo-season'
import { makeFixture } from '@/lib/rff/fixture'
import { createPreviewGateway } from '@/lib/league/preview-gateway'
import { renderWithLeague } from '@/test-utils/league'
import { whenLabel } from '../format'
import { useCoachesAdmin } from './use-coaches-admin'

const ready = (vm: ReturnType<typeof useCoachesAdmin>) => {
  if (!vm.ready) throw new Error('not ready')
  return vm
}

describe('coaches admin', () => {
  it('says when each coach last opened the app, and who signed in without being linked', async () => {
    const coaches = demoSeason.coaches.map((c, i) => ({ ...c, email: i < 2 ? `${c.id}@example.com` : undefined }))
    const { result } = await renderWithLeague(useCoachesAdmin, { season: { coaches } })
    await expect.poll(() => result.current.ready && result.current.unlinked.length).toBe(1)

    const seen = Object.fromEntries(ready(result.current).rows.map((r) => [r.coach.id, r.seen]))
    expect(seen.alex).toMatch(/^Last seen .+ · 14 visits$/)
    expect(seen[coaches[1].id]).toBe('Not seen yet')
    expect(seen[coaches[2].id]).toBeNull()
    expect(ready(result.current).unlinked[0]).toMatchObject({ email: 'someone@example.com', seen: expect.stringMatching(/ · 1 visit$/) })
  })

  it('checks visits again once a sign-in is linked', async () => {
    const gateway = createDemoGateway()
    const getVisits = vi.spyOn(gateway, 'getVisits')
    const { result } = await renderWithLeague(useCoachesAdmin, { gateway })
    await expect.poll(() => getVisits.mock.calls.length).toBe(1)

    act(() => ready(result.current).rows[1].link())
    await act(() => ready(result.current).linkDialog.save('someone@example.com'))
    await expect.poll(() => getVisits.mock.calls.length).toBe(2)
  })

  it('resets a sign-in once confirmed, in every season', async () => {
    const success = vi.spyOn(toast, 'success')
    const gateway = createDemoGateway({}, { years: [2025, 2026] })
    await gateway.updateCoach(2026, 'casey', { email: 'wrong@example.com' })
    expect((await gateway.getSeason(2025)).coaches.find((c) => c.id === 'casey')?.email).toBe('wrong@example.com')
    const { result } = await renderWithLeague(useCoachesAdmin, { gateway })
    await expect.poll(() => result.current.ready).toBe(true)

    const row = (id: string) => ready(result.current).rows.find((r) => r.coach.id === id)!
    expect(row('drew').canReset).toBe(false)
    expect(row('casey').canReset).toBe(true)
    act(() => row('casey').reset())
    expect(ready(result.current).resetDialog).toMatchObject({ open: true, title: "Reset Casey's sign-in?" })
    expect(ready(result.current).resetDialog.description).toMatch(/^wrong@example.com .*Anyone who signs in can then claim Casey/)

    await act(() => ready(result.current).resetDialog.confirm())
    expect(success).toHaveBeenLastCalledWith("Casey's sign-in is reset.")
    expect(ready(result.current).resetDialog.open).toBe(false)
    await expect.poll(() => row('casey').canReset).toBe(false)
    expect((await gateway.getSeason(2025)).coaches.find((c) => c.id === 'casey')?.email).toBeUndefined()
  })

  it("says an admin's sign-in has to be linked again, since nobody can claim them", async () => {
    const coaches = demoSeason.coaches.map((c) => (c.id === 'billie' ? { ...c, isAdmin: true, email: 'billie@example.com' } : c))
    const { result } = await renderWithLeague(useCoachesAdmin, { season: { coaches } })
    await expect.poll(() => result.current.ready).toBe(true)
    act(() => ready(result.current).rows.find((r) => r.coach.id === 'billie')!.reset())
    expect(ready(result.current).resetDialog.description).toMatch(/nobody can claim them/)
  })

  it('says when a save is done, and keeps the dialog open when it fails', async () => {
    const success = vi.spyOn(toast, 'success')
    const error = vi.spyOn(toast, 'error')
    const gateway = createDemoGateway()
    const { result } = await renderWithLeague(useCoachesAdmin, { gateway })
    await expect.poll(() => result.current.ready).toBe(true)

    const alex = ready(result.current).rows.find((r) => r.coach.id === 'alex')!
    await act(() => alex.togglePaid(!alex.coach.paid))
    expect(success).toHaveBeenLastCalledWith(alex.coach.paid ? 'Alex is marked as not paid.' : 'Alex has paid.')

    vi.spyOn(gateway, 'addCoach').mockRejectedValue(new Error('No room.'))
    act(() => ready(result.current).addDialog.openDialog())
    await act(() => ready(result.current).addDialog.save('Robin'))
    expect(error).toHaveBeenLastCalledWith('No room.')
    expect(ready(result.current).addDialog.open).toBe(true)
  })

  it('lists former coaches to add back, and refuses their names for someone new', async () => {
    const setup = demoSetupSeason()
    const robin = { ...setup.coaches[0], id: 'robin', personId: 'robin', name: 'Robin' }
    const gateway = createPreviewGateway({
      load: async (year) => (year === 2024 ? { ...demoSeason, season: 2024, status: 'complete', coaches: [robin] } : setup),
      years: async () => [2024, setup.season],
      currentUser: () => 'Alex',
    })
    const { result } = await renderWithLeague(useCoachesAdmin, { gateway, chosen: setup.season })
    await expect.poll(() => result.current.ready && result.current.addDialog.former.length).toBe(1)

    const dialog = ready(result.current).addDialog
    expect(dialog.former[0]).toMatchObject({ personId: 'robin', name: 'Robin', detail: 'Last played 2024', adding: false })
    expect(dialog.nameError('robin')).toBe('Robin coached in 2024: add them back from Former coaches.')
    expect(dialog.nameError('Alex')).toBe('Already in this season.')
    expect(dialog.nameError('Jordan')).toBeNull()

    act(() => dialog.openDialog())
    await act(() => ready(result.current).addDialog.former[0].add())
    expect(ready(result.current).addDialog.open).toBe(false)
    await expect.poll(() => ready(result.current).rows.some((r) => r.coach.id === 'robin')).toBe(true)
    await expect.poll(() => ready(result.current).addDialog.former).toEqual([])
  })

  it('only says the draft order was drawn once it is saved', async () => {
    const success = vi.spyOn(toast, 'success').mockClear()
    const gateway = createDemoGateway()
    vi.spyOn(gateway, 'setDraftOrder').mockRejectedValue(new Error('The draft has started.'))
    const { result } = await renderWithLeague(useCoachesAdmin, { gateway })
    await expect.poll(() => result.current.ready).toBe(true)
    await act(() => ready(result.current).drawOrder())
    expect(success).not.toHaveBeenCalled()
  })

  it('removes a coach once confirmed, warning that the fixture goes too', async () => {
    const success = vi.spyOn(toast, 'success')
    const season = makeFixture(demoSetupSeason(), 14).season
    const { result } = await renderWithLeague(useCoachesAdmin, { season })
    await expect.poll(() => result.current.ready).toBe(true)

    const row = ready(result.current).rows[0]
    act(() => row.remove())
    const dialog = ready(result.current).removeDialog
    expect(dialog.title).toBe(`Remove ${row.coach.name} from ${season.season}?`)
    expect(dialog.description).toMatch(/fixture includes them, so it is cleared/)

    await act(() => ready(result.current).removeDialog.confirm())
    expect(success).toHaveBeenLastCalledWith(`${row.coach.name} removed from ${season.season}. Make the fixture again.`)
    expect(ready(result.current).removeDialog.open).toBe(false)
    expect(ready(result.current).rows.map((r) => r.coach.id)).not.toContain(row.coach.id)
  })

  it('renames a coach in every season, from the Coaches page', async () => {
    const success = vi.spyOn(toast, 'success')
    const gateway = createDemoGateway({}, { years: [2025, 2026] })
    const { result } = await renderWithLeague(useCoachesAdmin, { gateway })
    await expect.poll(() => result.current.ready).toBe(true)

    const alex = ready(result.current).rows.find((r) => r.coach.id === 'alex')!
    act(() => alex.rename())
    const dialog = ready(result.current).renameDialog
    expect(dialog.canSave('Alex')).toBe(false)
    expect(dialog.error('billie')).toBe('Already a coach in 2026.')
    expect(dialog.canSave('Billie')).toBe(false)
    expect(dialog.canSave('Alexander')).toBe(true)

    await act(() => ready(result.current).renameDialog.save('Alexander'))
    expect(success).toHaveBeenLastCalledWith('Alex is now Alexander, in every season.')
    expect(ready(result.current).renameDialog.coach).toBeNull()
    expect((await gateway.getSeason(2025)).coaches.find((c) => c.id === 'alex')?.name).toBe('Alexander')
  })

  it('still shows the coaches when visits are not available', async () => {
    const gateway = createDemoGateway()
    vi.spyOn(gateway, 'getVisits').mockRejectedValue(new Error('no'))
    const { result } = await renderWithLeague(useCoachesAdmin, { gateway })
    await expect.poll(() => result.current.ready).toBe(true)
    expect(ready(result.current).rows.every((r) => r.seen === null)).toBe(true)
  })
})

describe('when something happened', () => {
  const now = new Date(2026, 2, 12, 15, 0)
  const at = (...a: [number, number, number, number, number]) => whenLabel(new Date(...a).toISOString(), now)

  it('is a time for today and yesterday, and a date before that', () => {
    expect(at(2026, 2, 12, 0, 5)).toMatch(/^today, 12:05/)
    expect(at(2026, 2, 11, 23, 55)).toMatch(/^yesterday, 11:55/)
    expect(at(2026, 2, 10, 9, 0)).toBe('10 Mar')
    expect(at(2025, 11, 31, 9, 0)).toBe('31 Dec 2025')
  })
})
