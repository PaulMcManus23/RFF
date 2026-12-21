// Test harness for view-model hooks: a fresh query cache and an in-memory demo gateway.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from 'vitest-browser-react'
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
}

export async function renderWithLeague<T>(hook: () => T, opts: Options = {}) {
  const gateway = opts.gateway ?? createDemoGateway(opts.season, { years: opts.years })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>
      <LeagueGatewayProvider gateway={gateway}>
        <ChosenSeasonProvider year={opts.chosen}>{children}</ChosenSeasonProvider>
      </LeagueGatewayProvider>
    </QueryClientProvider>
  )
  const rendered = await renderHook(hook, { wrapper })
  return { ...rendered, gateway, client }
}
