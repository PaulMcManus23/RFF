import { afterEach, describe, expect, it } from 'vitest'
import { useAuthStore, type CoachSession } from '@/stores/auth-store'
import { renderWithLeague } from '@/test-utils/league'
import { useSeason } from './hooks'
import { useSeasonRole, useSeasonYear } from './season-scope'

const years = [2025, 2026]

const useShown = () => ({ scope: useSeasonYear(), season: useSeason().data })

describe('the season being shown', () => {
  it('is the current season when the address names none', async () => {
    const { result } = await renderWithLeague(useShown, { years })
    await expect.poll(() => result.current.season?.season).toBe(2026)
    expect(result.current.scope).toMatchObject({ year: 2026, current: 2026 })
  })

  it('is the season the address names', async () => {
    const { result } = await renderWithLeague(useShown, { years, chosen: 2025 })
    await expect.poll(() => result.current.season?.season).toBe(2025)
    expect(result.current.season?.status).toBe('complete')
    expect(result.current.scope.current).toBe(2026)
  })

  it('falls back to the current season when the named one does not exist', async () => {
    const { result } = await renderWithLeague(useShown, { years, chosen: 2019 })
    await expect.poll(() => result.current.season?.season).toBe(2026)
  })

  it("is the next season once the last is complete and it's being set up", async () => {
    const { result } = await renderWithLeague(useShown, {
      years: [2026, 2027],
      season: { season: 2027, status: 'setup' },
    })
    await expect.poll(() => result.current.scope.year).toBe(2027)
  })
})

describe('a role in the season being shown', () => {
  const session: CoachSession = {
    coachId: 'alex',
    name: 'Alex',
    isAdmin: true,
    token: '',
    seasons: [
      { year: 2025, coachId: null, isAdmin: false },
      { year: 2026, coachId: 'alex', isAdmin: true },
    ],
  }
  afterEach(() => useAuthStore.setState({ session: null }))

  it('comes from the sign-in’s roles for that season', async () => {
    useAuthStore.setState({ session })
    const now = await renderWithLeague(() => useSeasonRole(), { years })
    await expect.poll(() => now.result.current).toEqual({ coachId: 'alex', isAdmin: true })

    const then = await renderWithLeague(() => useSeasonRole(), { years, chosen: 2025 })
    await expect.poll(() => then.result.current).toEqual({ coachId: null, isAdmin: false })
  })

  it('is the one coach and admin flag when the sign-in has no per-season roles', async () => {
    useAuthStore.setState({ session: { ...session, seasons: undefined } })
    const { result } = await renderWithLeague(() => useSeasonRole(), { years, chosen: 2025 })
    expect(result.current).toEqual({ coachId: 'alex', isAdmin: true })
  })
})
