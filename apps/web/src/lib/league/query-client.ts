import { MutationCache, QueryClient } from '@tanstack/react-query'
import { isSignInExpired, signInExpired } from '@/lib/auth/expiry'

/**
 * The app's query client. Any query or save that gets a 401 renews the sign-in, or asks for it (see
 * whenSignInExpires).
 *
 * While it's being renewed a query waits to be retried, so its page goes on loading until the browser
 * leaves it, instead of showing an error for a moment. A save does fail: the page comes back without
 * it, and whoever made it should know.
 */
export function createQueryClient({ production }: { production: boolean }) {
  return new QueryClient({
    mutationCache: new MutationCache({
      onError: (error) => {
        if (isSignInExpired(error)) signInExpired()
      },
    }),
    defaultOptions: {
      queries: {
        retry: (failures, error) => (isSignInExpired(error) ? signInExpired() : production && failures < 2),
        refetchOnWindowFocus: production,
        staleTime: 10 * 1000,
      },
    },
  })
}
