import type { Decorator, Preview } from '@storybook/react-vite'
import { withThemeByClassName } from '@storybook/addon-themes'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute, createRoute,
  createRouter,
} from '@tanstack/react-router'
import { DirectionProvider } from '@/context/direction-provider'
import { FontProvider } from '@/context/font-provider'
import { SearchProvider } from '@/context/search-provider'
import { LayoutProvider } from '@/context/layout-provider'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'
import { TooltipProvider } from '@/components/ui/tooltip'
import { createDemoGateway, demoSeason } from '@/test-fixtures/demo-season'
import { ChosenSeasonProvider } from '@/lib/league/chosen-season'
import { LeagueGatewayProvider } from '@/lib/league/gateway-context'
import { PEOPLE_KEY } from '@/lib/league/hooks'
import { SEASONS_KEY } from '@/lib/league/season-scope'
import type { Coach } from '@/lib/rff/types'
import '../src/styles/index.css'

/**
 * Every story gets: a QueryClient pre-filled with the fictional demo season (so pages
 * render without an API), a memory router (so <Link> works), and the app's providers.
 * Set parameters.app = true to render a story inside the app's layout (sidebar and all), and
 * parameters.path to the page's URL so the sidebar marks it as the current page.
 * parameters.years lists the seasons in the switcher (other years are played-out copies), and
 * parameters.chosen shows one of them as if picked in the switcher.
 * parameters.opening keeps the list of seasons loading, as while the app opens.
 * parameters.jottings is Alex's draft wish list and notes.
 * parameters.people adds former coaches (made-up LeaguePerson entries) to everyone in the season.
 */
const withApp: Decorator = (Story, ctx) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  // Pre-fill the cache so pages render on first paint; writes go through an in-memory gateway.
  // parameters.season swaps in another made-up season (the draft stories use one at draft time).
  const season = ctx.parameters.season ?? demoSeason
  qc.setQueryData(['season', season.season], season)
  const years: number[] = ctx.parameters.years ?? [season.season]
  if (!ctx.parameters.opening)
    qc.setQueryData(
      SEASONS_KEY,
      years.map((year) => ({ year, status: year === season.season ? season.status : 'complete' }))
    )
  const gateway = createDemoGateway(season === demoSeason ? {} : season, { years, jottings: ctx.parameters.jottings })
  if (ctx.parameters.opening) gateway.listSeasons = () => new Promise(() => {})
  if (ctx.parameters.people)
    qc.setQueryData(PEOPLE_KEY, [
      ...season.coaches.map((c: Coach) => ({ personId: c.personId, name: c.name, coachId: c.id, lastSeason: season.season })),
      ...ctx.parameters.people,
    ])
  const content = (
    <ChosenSeasonProvider year={ctx.parameters.chosen}>
      {ctx.parameters.app ? (
        <AuthenticatedLayout>
          <Story />
        </AuthenticatedLayout>
      ) : (
        <Story />
      )}
    </ChosenSeasonProvider>
  )
  const address: string = ctx.parameters.path ?? '/'
  const root = createRootRoute({ component: () => content })
  // The story's own address is a page, so a link that changes only the search stays on it, as in the app.
  const page = createRoute({ getParentRoute: () => root, path: address.split('?')[0] })
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: [address] }),
  })
  return (
    <QueryClientProvider client={qc}>
      <LeagueGatewayProvider gateway={gateway}>
      <FontProvider>
      <DirectionProvider>
      <LayoutProvider>
          <SearchProvider>
            <TooltipProvider>
              <RouterProvider router={router} />
            </TooltipProvider>
          </SearchProvider>
      </LayoutProvider>
      </DirectionProvider>
      </FontProvider>
      </LeagueGatewayProvider>
    </QueryClientProvider>
  )
}

const preview: Preview = {
  decorators: [
    withApp,
    withThemeByClassName({
      themes: { light: '', dark: 'dark' },
      defaultTheme: 'light',
      parentSelector: 'html',
    }),
  ],
  parameters: {
    layout: 'padded',
    controls: { matchers: { color: /(background|color)$/i } },
    a11y: { test: 'todo' },
  },
}

export default preview
