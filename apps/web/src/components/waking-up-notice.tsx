import { useWakingUpNotice } from '@/lib/league/use-waking-up-notice'

/** Tells people to hold tight while the free database wakes up. Renders nothing itself: it drives a toast. */
export function WakingUpNotice() {
  useWakingUpNotice()
  return null
}
