import { describe, expect, it, vi } from 'vitest'
import { availablePlayers } from '@/lib/rff/list-rules'
import { draftState } from '@/lib/rff/draft'
import { demoDraftSeason } from '@/test-fixtures/demo-draft'
import { createDemoGateway } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import type { LiveListener } from './gateway'
import { useLiveUpdates, useSeason } from './hooks'

/** The app open on a season part way through its draft. The gateway's own changes are someone else's. */
const open = async (shown?: number) => {
  const gateway = createDemoGateway(demoDraftSeason(7, 3), { years: [2025, 2026] })
  const watch = vi.spyOn(gateway, 'watch')
  const listSeasons = vi.spyOn(gateway, 'listSeasons')
  const getSeason = vi.spyOn(gateway, 'getSeason')
  const { result } = await renderWithLeague(
    () => {
      useLiveUpdates()
      return useSeason()
    },
    { gateway, chosen: shown }
  )
  await expect.poll(() => result.current.data).toBeDefined()
  const [listener] = watch.mock.calls[0] as [LiveListener]
  return { gateway, result, listener, listSeasons, getSeason }
}

/** Long enough for a refetch that shouldn't happen to have started. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 100))

describe('live updates', () => {
  it("fetch the season after a pick, but not the list of seasons: it hasn't changed", async () => {
    const { gateway, result, listSeasons } = await open()
    const season = result.current.data!
    const { overall, coachId } = draftState(season).next!

    await gateway.makePick(2026, { coachId, player: availablePlayers(season)[0], overall })

    await expect.poll(() => draftState(result.current.data!).picks.length).toBe(8)
    await settle()
    expect(listSeasons).toHaveBeenCalledTimes(1)
  })

  it('fetch the list when a season moves on', async () => {
    const { gateway, result, listSeasons } = await open()

    const { settings, status } = result.current.data!
    await gateway.saveSettings(2026, settings, 'setup', { settings, status })

    await expect.poll(() => result.current.data?.status).toBe('setup')
    await expect.poll(() => listSeasons.mock.calls.length).toBe(2)
  })

  it("fetch the list for a season it doesn't have, or one not open here", async () => {
    const { listener, listSeasons } = await open()

    listener.changed(2027)
    await expect.poll(() => listSeasons.mock.calls.length).toBe(2)

    listener.changed(2025)
    await expect.poll(() => listSeasons.mock.calls.length).toBe(3)
  })

  it('fetch everything after a break in the connection', async () => {
    const { listener, listSeasons, getSeason } = await open()
    const before = getSeason.mock.calls.length

    listener.changed(undefined)

    await expect.poll(() => listSeasons.mock.calls.length).toBe(2)
    await expect.poll(() => getSeason.mock.calls.length).toBe(before + 1)
  })
})
