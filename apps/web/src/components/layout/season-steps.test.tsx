import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
  useSearch,
} from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { ChosenSeasonProvider } from '@/lib/league/chosen-season'
import { LeagueGatewayProvider } from '@/lib/league/gateway-context'
import { createDemoGateway } from '@/test-fixtures/demo-season'
import { SeasonSteps } from './season-steps'

/** The buttons in a router that reads the season from the address, as the app's does. */
async function renderSteps(years: number[]) {
  const root = createRootRoute({
    validateSearch: (search): { season?: number } => ({ season: search.season as number | undefined }),
    component: function Root() {
      return (
        <ChosenSeasonProvider year={useSearch({ strict: false }).season}>
          <SeasonSteps />
        </ChosenSeasonProvider>
      )
    },
  })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const screen = await render(
    <QueryClientProvider client={new QueryClient()}>
      <LeagueGatewayProvider gateway={createDemoGateway({}, { years })}>
        {/* The app's router type is registered globally; this one is only for the test. */}
        <RouterProvider router={router as never} />
      </LeagueGatewayProvider>
    </QueryClientProvider>
  )
  return { screen, season: () => router.state.location.search.season }
}

describe('the back and forward season buttons', () => {
  it('step through the seasons, leaving the current one out of the address', async () => {
    const { screen, season } = await renderSteps([2024, 2025, 2026])
    await expect.element(screen.getByRole('button', { name: 'Next season' })).toBeDisabled()

    await screen.getByRole('button', { name: 'Previous season: 2025' }).click()
    await expect.poll(season).toBe(2025)
    await screen.getByRole('button', { name: 'Previous season: 2024' }).click()
    await expect.poll(season).toBe(2024)
    await expect.element(screen.getByRole('button', { name: 'Previous season' })).toBeDisabled()

    await screen.getByRole('button', { name: 'Next season: 2025' }).click()
    await screen.getByRole('button', { name: 'Next season: 2026' }).click()
    await expect.poll(season).toBeUndefined()
  })
})
