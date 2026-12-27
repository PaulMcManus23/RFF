import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { DirectionProvider } from '@/context/direction-provider'
import { FontProvider } from '@/context/font-provider'
import { ThemeProvider } from '@/context/theme-provider'
import type { LeagueGateway } from '@/lib/league/gateway'
import { LeagueGatewayProvider } from '@/lib/league/gateway-context'
import { createDemoGateway } from '@/test-fixtures/demo-season'
import { HomePage } from '.'

/** The home page in a router with a rounds page that takes `load` to be ready. */
async function openHome(gateway: LeagueGateway, load: () => Promise<void> = async () => {}) {
  const root = createRootRoute()
  const home = createRoute({ getParentRoute: () => root, path: '/', component: HomePage })
  const rounds = createRoute({
    getParentRoute: () => root,
    path: '/rounds',
    loader: load,
    component: () => <h1>The round</h1>,
  })
  const router = createRouter({
    routeTree: root.addChildren([home, rounds]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const app = await render(
    <QueryClientProvider client={client}>
      <LeagueGatewayProvider gateway={gateway}>
        <ThemeProvider>
          <FontProvider>
            <DirectionProvider>
              {/* The app's router type is registered globally; this one is only for the test. */}
              <RouterProvider router={router as never} />
            </DirectionProvider>
          </FontProvider>
        </ThemeProvider>
      </LeagueGatewayProvider>
    </QueryClientProvider>
  )
  return { app, router }
}

describe('the home page', () => {
  it('shows only its spinner until the page it goes on to has loaded', async () => {
    let loaded = () => {}
    const { app, router } = await openHome(createDemoGateway(), () => new Promise((resolve) => (loaded = resolve)))
    const spinner = app.getByText('Opening RFF…')
    await expect.poll(() => router.state.location.pathname).toBe('/rounds')
    await expect.element(spinner).toBeVisible()
    expect(document.querySelector('[data-slot=sidebar], header')).toBeNull()
    loaded()
    await expect.element(app.getByRole('heading', { name: 'The round' })).toBeVisible()
    await expect.element(spinner).not.toBeInTheDocument()
  })

  it('stops at an error, with the menu, until someone tries again', async () => {
    const gateway = createDemoGateway()
    const listSeasons = vi.spyOn(gateway, 'listSeasons').mockRejectedValue(new Error('No connection.'))
    const { app } = await openHome(gateway)
    await expect.element(app.getByText('No connection.')).toBeInTheDocument()
    // The menu needs the seasons too, but doesn't ask for them again.
    expect(document.querySelector('header')).not.toBeNull()
    await new Promise((r) => setTimeout(r, 300))
    expect(listSeasons).toHaveBeenCalledTimes(1)

    listSeasons.mockRestore()
    await app.getByRole('button', { name: 'Try again' }).click()
    await expect.element(app.getByRole('heading', { name: 'The round' })).toBeVisible()
  })
})
