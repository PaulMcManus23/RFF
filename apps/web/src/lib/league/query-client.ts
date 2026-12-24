import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { isSignInExpired, signInExpired } from '@/lib/auth/expiry'

/** A call the API turned away because the sign-in has gone: sign in again (see whenSignInExpires). */
const onError = (error: unknown) => {
  if (isSignInExpired(error)) signInExpired()
}

/**
 * The app's query client. Any query or save that gets a 401 renews the sign-in (or asks for it), and
 * none is retried (retrying won't bring back an expired sign-in).
 */
export function createQueryClient({ production }: { production: boolean }) {
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        retry: (failures, error) => production && failures < 2 && !isSignInExpired(error),
        refetchOnWindowFocus: production,
        staleTime: 10 * 1000,
      },
    },
  })
}
