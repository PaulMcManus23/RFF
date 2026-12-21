import { describe, expect, it, vi } from 'vitest'
import { availablePlayers, playerKey } from '@/lib/rff/list-rules'
import { demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { useListChange } from './use-list-change'

describe('useListChange', () => {
  it('needs an outgoing and an incoming player before it can submit', async () => {
    const { result, act } = await renderWithLeague(() =>
      useListChange({ season: demoSeason, coachId: 'billie', isAdmin: false, onDone: vi.fn() })
    )
    expect(result.current.canSubmit).toBe(false)
    await act(() => result.current.setOutPick('3'))
    await act(() => result.current.setInKey(playerKey(availablePlayers(demoSeason)[0])))
    expect(result.current.canSubmit).toBe(true)
    expect(result.current.submitLabel).toMatch(/^Swap /)
  })

  it('saves through the gateway and closes', async () => {
    const onDone = vi.fn()
    const incoming = availablePlayers(demoSeason)[0]
    const { result, act, gateway } = await renderWithLeague(() =>
      useListChange({ season: demoSeason, coachId: 'billie', out: '3', incoming, isAdmin: false, onDone })
    )
    await act(async () => {
      await result.current.submit()
    })
    expect(onDone).toHaveBeenCalled()
    const saved = await gateway.getSeason(2026)
    expect(saved.lists.billie.find((p) => p.pick === '3')?.delisted).toBe(true)
    expect(saved.audit[0]).toMatchObject({ by: 'Alex', action: 'list-change' })
  })

  it('blocks a coach with no changes left, but lets an admin override', async () => {
    const full = { ...demoSeason, settings: { ...demoSeason.settings, changesAllowed: 1 } }
    const args = { season: full, coachId: 'billie', out: '3', incoming: availablePlayers(full)[0], onDone: vi.fn() }
    const coach = await renderWithLeague(() => useListChange({ ...args, isAdmin: false }))
    expect(coach.result.current.limitHit).toBe(true)
    expect(coach.result.current.canSubmit).toBe(false)

    const admin = await renderWithLeague(() => useListChange({ ...args, isAdmin: true }))
    await admin.act(() => admin.result.current.setOverride(true))
    expect(admin.result.current.canSubmit).toBe(true)
  })
})
