import { act } from 'react'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LeagueGatewayProvider } from '@/lib/league/gateway-context'
import { SEASONS_KEY } from '@/lib/league/season-scope'
import { createDemoGateway, demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { ClaimPage } from '.'
import { useClaim } from './use-claim'

// Alex to Eden have a sign-in; Frankie, Gus and Harper don't.
const coaches = demoSeason.coaches.map((c, i) => ({ ...c, isAdmin: undefined, email: i < 5 ? `${c.id}@example.com` : undefined }))
const email = 'new@example.com'

async function open(gateway = createDemoGateway({ coaches })) {
  const onClaimed = vi.fn()
  const { result, client } = await renderWithLeague(() => useClaim({ email, onClaimed }), { gateway })
  const vm = () => {
    if (!result.current.ready) throw new Error('not ready')
    return result.current
  }
  await expect.poll(() => result.current.ready).toBe(true)
  const pick = (name: string) => act(() => vm().coaches.find((c) => c.name === name)!.pick())
  return { vm, pick, gateway, client, onClaimed }
}

describe('claiming a coach', () => {
  afterEach(() => vi.restoreAllMocks())

  it('lists the names nobody has claimed, and lets someone in once they confirm', async () => {
    const { vm, pick, gateway, onClaimed } = await open()
    expect(vm().coaches.map((c) => c.name)).toEqual(['Frankie', 'Gus', 'Harper'])

    await pick('Gus')
    expect(vm().confirm).toMatchObject({ open: true, title: 'Are you Gus?', confirmText: "Yes, I'm Gus" })
    expect(vm().confirm.description).toContain(email)
    expect((await gateway.getSeason(2026)).coaches.find((c) => c.id === 'gus')?.email).toBeUndefined()

    await act(() => vm().confirm.save())
    expect(onClaimed).toHaveBeenCalledTimes(1)
    const season = await gateway.getSeason(2026)
    expect(season.coaches.find((c) => c.id === 'gus')?.email).toBeTruthy()
    expect(season.audit[0]).toMatchObject({ by: 'Gus', detail: 'Gus signed in and claimed their coach' })
  })

  it('keeps asking when the claim fails, but not once someone else has the coach', async () => {
    const error = vi.spyOn(toast, 'error')
    const { vm, pick, gateway, onClaimed } = await open()

    await pick('Gus')
    vi.spyOn(gateway, 'claimCoach').mockRejectedValueOnce(new Error('No connection.'))
    await act(() => vm().confirm.save())
    expect(error).toHaveBeenLastCalledWith('No connection.')
    expect(vm().confirm.open).toBe(true)

    // Another person claims Gus in the meantime.
    await gateway.claimCoach(2026, 'gus')
    await act(() => vm().confirm.save())
    expect(error).toHaveBeenLastCalledWith("That coach can't be claimed any more. Pick another, or ask an admin to link your sign-in.")
    await expect.poll(() => vm().confirm.open).toBe(false)
    expect(vm().coaches.map((c) => c.name)).toEqual(['Frankie', 'Harper'])
    expect(onClaimed).not.toHaveBeenCalled()
  })

  it('forgets what was refused before the claim, so someone who was reset is not let in to an old error', async () => {
    const { vm, pick, client, onClaimed } = await open()
    await client.prefetchQuery({ queryKey: SEASONS_KEY, queryFn: () => Promise.reject(new Error("Your sign-in isn't linked to a coach yet.")) })
    expect(client.getQueryState(SEASONS_KEY)?.status).toBe('error')

    await pick('Gus')
    onClaimed.mockImplementation(() => expect(client.getQueryState(SEASONS_KEY)).toBeUndefined())
    await act(() => vm().confirm.save())
    expect(onClaimed).toHaveBeenCalledTimes(1)
    expect(client.getQueryData(['season', 2026])).toBeTruthy()
  })

  const openPage = (gateway: ReturnType<typeof createDemoGateway>, onClaimed = () => {}) =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LeagueGatewayProvider gateway={gateway}>
          <ClaimPage email={email} onClaimed={onClaimed} />
        </LeagueGatewayProvider>
      </QueryClientProvider>
    )

  it('gives the spinner the window until the names arrive', async () => {
    const gateway = createDemoGateway({ coaches })
    const names = await gateway.listUnclaimed()
    let arrive = () => {}
    gateway.listUnclaimed = () => new Promise((resolve) => (arrive = () => resolve(names)))
    const page = await openPage(gateway)
    const heading = page.getByRole('heading', { name: 'Which coach are you?' })
    await expect.element(page.getByRole('status')).toHaveTextContent('Finding coaches…')
    await expect.element(heading).not.toBeInTheDocument()
    arrive()
    await expect.element(heading).toBeVisible()
    await expect.element(page.getByRole('status')).not.toBeInTheDocument()
  })

  it('works from the page itself', async () => {
    const onClaimed = vi.fn()
    const page = await openPage(createDemoGateway({ coaches }), onClaimed)
    await userEvent.click(page.getByRole('button', { name: 'Harper' }))
    await userEvent.click(page.getByRole('button', { name: "Yes, I'm Harper" }))
    await expect.poll(() => onClaimed.mock.calls.length).toBe(1)
  })

  it('says so when there is nobody left to claim, and when the names could not be loaded', async () => {
    const full = await openPage(createDemoGateway({ coaches: coaches.map((c) => ({ ...c, email: `${c.id}@example.com` })) }))
    await expect.element(full.getByText(/no names left to claim/)).toBeVisible()
    await full.unmount()

    const gateway = createDemoGateway({ coaches })
    vi.spyOn(gateway, 'listUnclaimed').mockRejectedValueOnce(new Error('No connection.'))
    const failed = await openPage(gateway)
    await expect.element(failed.getByRole('alert')).toHaveTextContent('No connection.')
    await userEvent.click(failed.getByRole('button', { name: 'Try again' }))
    await expect.element(failed.getByRole('button', { name: 'Gus' })).toBeVisible()
  })
})
