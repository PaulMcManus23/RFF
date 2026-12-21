import { createContext, useContext } from 'react'
import type { LeagueGateway } from './gateway'

const GatewayContext = createContext<LeagueGateway | null>(null)

export function LeagueGatewayProvider({ gateway, children }: { gateway: LeagueGateway; children: React.ReactNode }) {
  return <GatewayContext.Provider value={gateway}>{children}</GatewayContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLeagueGateway(): LeagueGateway {
  const gateway = useContext(GatewayContext)
  if (!gateway) throw new Error('useLeagueGateway needs a <LeagueGatewayProvider>.')
  return gateway
}
