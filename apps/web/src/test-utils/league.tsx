// Test harness for view-model hooks, and views bound to one: a fresh query cache and an in-memory demo gateway.
import { createContext, useContext } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { render, renderHook } from 'vitest-browser-react'
import { ChosenSeasonProvider } from '@/lib/league/chosen-season'
import { LeagueGatewayProvider } from '@/lib/league/gateway-context'
import type { LeagueGateway } from '@/lib/league/gateway'
import type { Season } from '@/lib/rff/types'
import { createDemoGateway } from '@/test-fixtures/demo-season'

type Options = {
  gateway?: LeagueGateway
  season?: Partial<Season>
  /** Years with seasons (others are played-out copies of the demo season). */
  years?: number[]
  /** The season the address names, as if chosen in the season switcher. */
  chosen?: number
  /** The page's address, for a hook that reads it. */
  address?: string
}

const Page = createContext<React.ReactNode>(null)

/** A router with one page, at the address given, holding whatever is in `Page`. A new search is a fresh page. */
async function onePageRouter(address: string) {
  const root = createRootRoute({ notFoundComponent: () => null })
  const page = createRoute({
    getParentRoute: () => root,
    path: address.split('?')[0],
    component: function CurrentPage() {
      return useContext(Page)
    },
    validateSearch: (search: Record<string, unknown>) => search,
    remountDeps: ({ search }) => search,
  })
  const router = createRouter({ routeTree: root.addChildren([page]), history: createMemoryHistory({ initialEntries: [address] }) })
  await router.load()
  return router
}

async function leagueFor(opts: Options) {
  const gateway = opts.gateway ?? createDemoGateway(opts.season, { years: opts.years })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const router = await onePageRouter(opts.address ?? '/')
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>
      <LeagueGatewayProvider gateway={gateway}>
        <ChosenSeasonProvider year={opts.chosen}>
          <Page.Provider value={children}>
            {/* The app's router type is registered globally; this one is only for the test. */}
            <RouterProvider router={router as never} />
          </Page.Provider>
        </ChosenSeasonProvider>
      </LeagueGatewayProvider>
    </QueryClientProvider>
  )
  return { wrapper, gateway, client, router }
}

export async function renderWithLeague<T>(hook: () => T, opts: Options = {}) {
  const { wrapper, ...league } = await leagueFor(opts)
  return { ...(await renderHook(hook, { wrapper })), ...league }
}

/** The same around a view, for what only shows once it's drawn. */
export async function renderViewWithLeague(view: React.ReactNode, opts: Options = {}) {
  const { wrapper, ...league } = await leagueFor(opts)
  return { ...(await render(view, { wrapper })), ...league }
}
