import { createDemoGateway } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useJottingOutbox } from '@/stores/jotting-outbox-store'
import { noteWish, togglePosition, toggleWish } from '@/lib/rff/wish-list'
import { useJottings } from './use-jottings'

const a = { player: 'A', club: 'ADE' }

async function render(gateway = createDemoGateway()) {
  const r = await renderWithLeague(() => useJottings(2026, 'alex', true), {
    gateway,
  })
  await expect.poll(() => r.result.current.list).toBeDefined()
  return r
}

describe('useJottings', () => {
  beforeEach(() => {
    sessionStorage.clear()
    useJottingOutbox.setState({ boxes: {} })
  })

  it('shows changes at once and saves them together', async () => {
    const gateway = createDemoGateway()
    const save = vi.spyOn(gateway, 'saveJottings')
    const { result, act } = await render(gateway)

    await act(() => result.current.update((l) => toggleWish(l, a)))
    await act(() => result.current.update(() => noteWish(a, 'Qu')))
    await act(() => result.current.update(() => noteWish(a, 'Quick')))

    expect(result.current.list).toMatchObject([{ ...a, note: 'Quick' }])
    expect(result.current.state).toBe('saving')
    await expect.poll(() => result.current.state).toBe('saved')
    expect(save.mock.calls).toEqual([
      [2026, 'alex', [{ ...a, wished: true, rank: 1, note: 'Quick' }]],
    ])
  })

  it("keeps another device's change to the same player", async () => {
    const { result, act, gateway } = await render()
    await act(() => result.current.update((l) => toggleWish(l, a)))
    await expect.poll(() => result.current.state).toBe('saved')

    await gateway.saveJottings(2026, 'alex', noteWish(a, 'From the phone'))
    await act(() => result.current.update((l) => togglePosition(l, a, 'F')))

    await expect.poll(() => result.current.state).toBe('saved')
    expect(result.current.list).toMatchObject([
      { note: 'From the phone', positions: ['F'], wished: true },
    ])
  })

  it('keeps changes that could not be saved, and saves them with the next', async () => {
    const gateway = createDemoGateway()
    const save = vi
      .spyOn(gateway, 'saveJottings')
      .mockRejectedValueOnce(new Error('No connection'))
    const { result, act } = await render(gateway)

    await act(() => result.current.update((l) => toggleWish(l, a)))
    await expect.poll(() => result.current.state).toBe('failed')
    expect(result.current.list).toHaveLength(1)
    expect(sessionStorage.getItem('rff.jotting-outbox')).toContain('"A"')

    await act(() => result.current.update(() => noteWish(a, 'Quick')))
    await expect.poll(() => result.current.state).toBe('saved')
    expect(save).toHaveBeenCalledTimes(2)
    expect(await gateway.getJottings(2026, 'alex')).toMatchObject([
      { note: 'Quick', wished: true },
    ])
    expect(sessionStorage.getItem('rff.jotting-outbox')).toBe('{}')
  })

  it('saves straight away when the page is left', async () => {
    const { result, act, gateway, unmount } = await render()
    await act(() => result.current.update((l) => toggleWish(l, a)))
    await unmount()
    expect(await gateway.getJottings(2026, 'alex')).toHaveLength(1)
  })
})
