import { useEffect } from 'react'
import { toast } from 'sonner'
import { create } from 'zustand'
import { useSlowRequests } from './slow-requests'

export const WAKING_UP = {
  id: 'waking-up',
  title: 'Waking up RFF…',
  message: "The free database sleeps when nobody's using it, so the first load can take up to a minute. Hold tight.",
}

/** How many spinners on the page would say it themselves, so there's no need for the toast. */
const useSaidOnPage = create<{ spinners: number }>(() => ({ spinners: 0 }))

const addSpinner = (n: number) => useSaidOnPage.setState((s) => ({ spinners: s.spinners + n }))

/**
 * Shows a toast while any API call is running slow (a cold start), and takes it away after.
 * Once dismissed it stays away for the rest of that wait. A page's own spinner takes its place.
 */
export function useWakingUpNotice() {
  const slow = useSlowRequests((s) => s.slow > 0)
  const saidOnPage = useSaidOnPage((s) => s.spinners > 0)
  const show = slow && !saidOnPage
  useEffect(() => {
    if (show)
      toast.loading(WAKING_UP.title, {
        id: WAKING_UP.id,
        description: WAKING_UP.message,
        duration: Infinity,
        // A loading toast has no close button of its own.
        action: { label: 'Dismiss', onClick: () => toast.dismiss(WAKING_UP.id) },
      })
    else toast.dismiss(WAKING_UP.id)
  }, [show])
}

/** For a spinner that fills the page: what to say during a cold start (else null). Keeps the toast away. */
export function useWakingUpOnPage() {
  useEffect(() => {
    addSpinner(1)
    return () => addSpinner(-1)
  }, [])
  return useSlowRequests((s) => s.slow > 0) ? WAKING_UP : null
}
