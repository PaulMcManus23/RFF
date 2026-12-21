import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createDemoGateway, demoSeason } from '@/test-fixtures/demo-season'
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
