import { create } from 'zustand'

/**
 * How long an API call takes before people are told it's slow. Calls normally take well under a
 * second; past this the free database is most likely waking up (it pauses when idle, and the
 * first call after that waits up to about a minute while it resumes).
 */
export const SLOW_AFTER_MS = 10_000

/** How many calls are running slow right now. */
export const useSlowRequests = create<{ slow: number }>(() => ({ slow: 0 }))

const add = (n: number) => useSlowRequests.setState((s) => ({ slow: Math.max(0, s.slow + n) }))

/** Counts `work` as slow once it has taken longer than `afterMs`, until it settles. */
export function trackSlow<T>(work: Promise<T>, afterMs = SLOW_AFTER_MS): Promise<T> {
  let counted = false
  const timer = setTimeout(() => {
    counted = true
    add(1)
  }, afterMs)
  const settle = () => {
    clearTimeout(timer)
    if (counted) add(-1)
  }
  work.then(settle, settle)
  return work
}

/** fetch, counted as slow when it takes a while. API calls go through this. */
export const trackedFetch: typeof fetch = (input, init) => trackSlow(fetch(input, init))
