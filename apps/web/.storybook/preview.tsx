import type { Decorator, Preview } from '@storybook/react-vite'
import { withThemeByClassName } from '@storybook/addon-themes'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { DirectionProvider } from '@/context/direction-provider'
import { FontProvider } from '@/context/font-provider'
import { SearchProvider } from '@/context/search-provider'
import { LayoutProvider } from '@/context/layout-provider'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'
import { TooltipProvider } from '@/components/ui/tooltip'
import { createDemoGateway, demoSeason } from '@/test-fixtures/demo-season'
import { LeagueGatewayProvider } from '@/lib/league/gateway-context'
import '../src/styles/index.css'

/**
 * Every story gets: a QueryClient pre-filled with the fictional demo season (so pages
 * render without an API), a memory router (so <Link> works), and the app's providers.
 * Set parameters.app = true to render a story inside the app's layout (sidebar and all), and
 * parameters.path to the page's URL so the sidebar marks it as the current page.
 */
const withApp: Decorator = (Story, ctx) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  // Pre-fill the cache so pages render on first paint; writes go through an in-memory gateway.
  // parameters.season swaps in another made-up season (the draft stories use one at draft time).
  const season = ctx.parameters.season ?? demoSeason
  qc.setQueryData(['season', season.season], season)
  const gateway = createDemoGateway(season === demoSeason ? {} : season)
  const content = ctx.parameters.app ? (
    <AuthenticatedLayout>
      <Story />
    </AuthenticatedLayout>
  ) : (
    <Story />
  )
  const root = createRootRoute({ component: () => content })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: [ctx.parameters.path ?? '/'] }),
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
