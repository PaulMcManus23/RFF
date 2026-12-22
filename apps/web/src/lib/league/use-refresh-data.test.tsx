import { createDemoGateway } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { describe, expect, it, vi } from 'vitest'
import { useSeason } from './hooks'
import { useRefreshData } from './use-refresh-data'

describe('refresh', () => {
  it('fetches the season on screen again', async () => {
    const gateway = createDemoGateway()
    const getSeason = vi.spyOn(gateway, 'getSeason')
    const { result, act } = await renderWithLeague(() => ({ season: useSeason(), data: useRefreshData() }), { gateway })
    await expect.poll(() => result.current.season.data).toBeDefined()
    const before = getSeason.mock.calls.length

    await act(async () => result.current.data.refresh())

    await expect.poll(() => getSeason.mock.calls.length).toBeGreaterThan(before)
    await expect.poll(() => result.current.data.refreshing).toBe(false)
  })
})
