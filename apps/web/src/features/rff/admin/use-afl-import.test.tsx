import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createDemoGateway, demoAflPlayers, demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { useAflImport } from './use-afl-import'

describe('importing club lists', () => {
  it('fetches from the AFL, previews, and imports the ids', async () => {
    const done = vi.fn()
    const { result, gateway } = await renderWithLeague(() => useAflImport(demoSeason, done))
    await act(() => result.current.fetchFromAfl())

    expect(result.current.readSummary).toBe(`${demoAflPlayers.length} players fetched from the AFL, with links to their profiles`)
    expect(result.current.stats.slice(0, 3).map((s) => s.value)).toEqual([1, 1, 0])
    expect(result.current.respelled).toContain('Nicholas')

    await act(() => result.current.apply())
    expect(done).toHaveBeenCalled()
    const saved = await gateway.getSeason(demoSeason.season)
    expect(saved.players.every((p) => p.aflId !== undefined)).toBe(true)
  })

  it('goes back to pasted text once someone types', async () => {
    const { result } = await renderWithLeague(() => useAflImport(demoSeason, () => {}))
    await act(() => result.current.fetchFromAfl())
    await act(async () => result.current.setText('Nick Smith, COL'))
    expect(result.current.readSummary).toBe('1 players read')
  })

  it("stays as it was when the AFL can't be reached", async () => {
    const gateway = { ...createDemoGateway(), fetchAflPlayers: () => Promise.reject(new Error('No answer.')) }
    const { result } = await renderWithLeague(() => useAflImport(demoSeason, () => {}), { gateway })
    await act(async () => result.current.setText('Nick Smith, COL'))
    await act(() => result.current.fetchFromAfl())
    expect(result.current.text).toBe('Nick Smith, COL')
    expect(result.current.canApply).toBe(true)
  })
})
