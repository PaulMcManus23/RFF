// Test harness for view-model hooks: a fresh query cache and an in-memory demo gateway.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from 'vitest-browser-react'
import { LeagueGatewayProvider } from '@/lib/league/gateway-context'
import type { LeagueGateway } from '@/lib/league/gateway'
import type { Season } from '@/lib/rff/types'
import { createDemoGateway } from '@/test-fixtures/demo-season'

export async function renderWithLeague<T>(hook: () => T, opts: { gateway?: LeagueGateway; season?: Partial<Season> } = {}) {
  const gateway = opts.gateway ?? createDemoGateway(opts.season)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>
      <LeagueGatewayProvider gateway={gateway}>{children}</LeagueGatewayProvider>
    </QueryClientProvider>
  )
  const rendered = await renderHook(hook, { wrapper })
  return { ...rendered, gateway, client }
}
