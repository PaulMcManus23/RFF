import { describe, expect, it } from 'vitest'
import { createDemoGateway } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { useHomePage } from './use-home-page'

describe('the page the app opens on', () => {
  it.each(['setup', 'drafting'] as const)('is the draft while the season is in %s', async (status) => {
    const { result } = await renderWithLeague(useHomePage, {
      years: [2026, 2027],
      season: { season: 2027, status },
    })
    await expect.poll(() => result.current).toMatchObject({ ready: true, to: '/draft' })
  })

  it.each(['in-season', 'finals'] as const)('is the current round while the season is %s', async (status) => {
    const { result } = await renderWithLeague(useHomePage, { season: { status } })
    await expect.poll(() => result.current).toMatchObject({ ready: true, to: '/rounds' })
  })

  it('is the ladder once the season is complete', async () => {
    const { result } = await renderWithLeague(useHomePage, { season: { status: 'complete' } })
    await expect.poll(() => result.current).toMatchObject({ ready: true, to: '/ladder' })
  })

  it('is the ladder of a past season the address names, while the next is set up', async () => {
    const { result } = await renderWithLeague(useHomePage, {
      years: [2026, 2027],
      season: { season: 2027, status: 'setup' },
      chosen: 2026,
    })
    await expect.poll(() => result.current).toMatchObject({ ready: true, to: '/ladder' })
  })

  it('says what it is doing until the seasons arrive', async () => {
    const gateway = createDemoGateway()
    const seasons = await gateway.listSeasons()
    let arrive = () => {}
    gateway.listSeasons = () => new Promise((resolve) => (arrive = () => resolve(seasons)))
    const { result } = await renderWithLeague(useHomePage, { gateway })
    expect(result.current).toMatchObject({ ready: false, opening: { title: 'Opening RFF…' }, error: null })
    arrive()
    await expect.poll(() => result.current.ready).toBe(true)
  })

  it("says so when the seasons can't be loaded", async () => {
    const gateway = createDemoGateway()
    gateway.listSeasons = () => Promise.reject(new Error('No connection.'))
    const { result } = await renderWithLeague(useHomePage, { gateway })
    await expect.poll(() => result.current).toMatchObject({ ready: false, error: { message: 'No connection.' } })
  })
})
