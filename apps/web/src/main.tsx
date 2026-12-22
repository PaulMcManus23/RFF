import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createHashHistory,
  createRouter,
} from '@tanstack/react-router'
import { isSignInExpired, signInExpired, whenSignInExpires } from '@/lib/auth/expiry'
import { createAppGateway } from '@/lib/league/app-gateway'
import { LeagueGatewayProvider } from '@/lib/league/gateway-context'
import { DirectionProvider } from './context/direction-provider'
import { FontProvider } from './context/font-provider'
import { ThemeProvider } from './context/theme-provider'
// Generated Routes
import { routeTree } from './routeTree.gen'
// Styles
import './styles/index.css'

/** A call the API turned away because the sign-in has gone: sign in again (see whenSignInExpires below). */
const onError = (error: unknown) => {
  if (isSignInExpired(error)) signInExpired()
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      // Retrying won't bring back an expired sign-in.
      retry: (failures, error) => import.meta.env.PROD && failures < 2 && !isSignInExpired(error),
      refetchOnWindowFocus: import.meta.env.PROD,
      staleTime: 10 * 1000,
    },
  },
})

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

// An expired sign-in: forget what was loaded and sign in again, coming back to the same page.
whenSignInExpires(() => {
  queryClient.clear()
  void router.navigate({
    to: '/sign-in',
    search: { redirect: router.state.location.href, expired: true },
  })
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
