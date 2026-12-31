import { demoDraftSeason, demoSetupSeason } from '@/test-fixtures/demo-draft'
import { createDemoGateway } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { describe, expect, it } from 'vitest'
import type { Season } from '@/lib/rff/types'
import { useSpectatorPage } from './use-spectator-page'

async function render(season: Season) {
  const { result } = await renderWithLeague(() => useSpectatorPage(), {
    gateway: createDemoGateway(season),
  })
  await expect.poll(() => result.current.ready).toBe(true)
  return result.current as Extract<typeof result.current, { ready: true }>
}

describe('useSpectatorPage', () => {
  it('shows who is on the clock, who follows and the last pick', async () => {
    const vm = await render(demoDraftSeason(1, 3))
    expect(vm.clock?.coach.name).toBe('Billie')
    expect(vm.clock?.detail).toBe('Pick 2 of 24, round 1')
    expect(vm.comingUp.map((c) => c.overall)).toEqual([3, 4, 5])
    expect(vm.lastPick?.label).toBe('Pick 1, Alex')
    expect(vm.board?.rows[0].cells[1].onClock).toBe(true)
  })

  it('names nobody past the last pick', async () => {
    const vm = await render(demoDraftSeason(23, 3))
    expect(vm.clock).not.toBeNull()
    expect(vm.comingUp).toEqual([])
  })

  it('says when the draft is still to open, or done', async () => {
    const before = await render(demoSetupSeason(3))
    expect(before.message).toMatch(/hasn't opened/)
    expect(before.board).toBeNull()
    const done = await render(demoDraftSeason(24, 3))
    expect(done.clock).toBeNull()
    expect(done.message).toBe('The draft is complete')
    expect(done.board).not.toBeNull()
  })
})
