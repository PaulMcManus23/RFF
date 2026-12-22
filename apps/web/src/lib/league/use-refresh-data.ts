import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { refreshSession } from '@/lib/auth'

/**
 * Fetches everything on screen again, and who's signed in. The installed app (PWA) has no browser
 * reload button, so the header offers this, and a page that failed to load offers it as Try again.
 */
export function useRefreshData() {
  const queryClient = useQueryClient()
  const refreshing = useIsFetching() > 0
  return {
    refreshing,
    refresh: () => {
      void refreshSession()
      void queryClient.invalidateQueries()
    },
  }
}
