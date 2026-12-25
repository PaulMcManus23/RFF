import { useEffect } from 'react'
import { toast } from 'sonner'
import { useSlowRequests } from './slow-requests'

export const WAKING_UP = {
  id: 'waking-up',
  title: 'Waking up RFF…',
  description: "The free database sleeps when nobody's using it, so the first load can take up to a minute. Hold tight.",
}

/**
 * Shows a toast while any API call is running slow (a cold start), and takes it away after.
 * Once dismissed it stays away for the rest of that wait.
 */
export function useWakingUpNotice() {
  const slow = useSlowRequests((s) => s.slow > 0)
  useEffect(() => {
    if (slow)
      toast.loading(WAKING_UP.title, {
        id: WAKING_UP.id,
        description: WAKING_UP.description,
        duration: Infinity,
        // A loading toast has no close button of its own.
        action: { label: 'Dismiss', onClick: () => toast.dismiss(WAKING_UP.id) },
      })
    else toast.dismiss(WAKING_UP.id)
  }, [slow])
}
