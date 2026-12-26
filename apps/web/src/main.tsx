import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createHashHistory,
  createRouter,
} from '@tanstack/react-router'
import { authProvider } from '@/lib/auth'
import { whenSignInExpires } from '@/lib/auth/expiry'
import { createAppGateway } from '@/lib/league/app-gateway'
import { LeagueGatewayProvider } from '@/lib/league/gateway-context'
import { createQueryClient } from '@/lib/league/query-client'
import { DirectionProvider } from './context/direction-provider'
import { FontProvider } from './context/font-provider'
import { ThemeProvider } from './context/theme-provider'
// Generated Routes
import { routeTree } from './routeTree.gen'
// Styles
import './styles/index.css'

const queryClient = createQueryClient({ production: import.meta.env.PROD })

const gateway = createAppGateway()

// Hash routing lets a static preview build work from any folder (VITE_HASH_ROUTER=1).
const history =
  import.meta.env.VITE_HASH_ROUTER === '1' ? createHashHistory() : undefined

const router = createRouter({
  routeTree,
  history,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
})

// An expired sign-in: renew it, or forget what was loaded and ask. Both come back to the same page.
const { renew } = authProvider
whenSignInExpires({
  renew: renew && (() => renew(router.state.location.href)),
  askToSignIn: () => {
    queryClient.clear()
    void router.navigate({
      to: '/sign-in',
      search: { redirect: router.state.location.href, expired: true },
    })
  },
  askToClaim: () => {
    queryClient.clear()
    void router.navigate({ to: '/claim' })
  },
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

const rootElement = document.getElementById('root')!
if (!rootElement.innerHTML) {
  ReactDOM.createRoot(rootElement).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <LeagueGatewayProvider gateway={gateway}>
        <ThemeProvider>
          <FontProvider>
            <DirectionProvider>
              <RouterProvider router={router} />
            </DirectionProvider>
          </FontProvider>
        </ThemeProvider>
        </LeagueGatewayProvider>
      </QueryClientProvider>
    </StrictMode>
  )
}
