import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SLOW_AFTER_MS, trackSlow, useSlowRequests } from './slow-requests'

const slow = () => useSlowRequests.getState().slow

describe('slow requests', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useSlowRequests.setState({ slow: 0 })
  })
  afterEach(() => vi.useRealTimers())

  it('counts a call as slow once it passes the threshold, until it settles', async () => {
    let finish!: (v: string) => void
    const call = trackSlow(new Promise<string>((r) => (finish = r)))
    vi.advanceTimersByTime(SLOW_AFTER_MS - 1)
    expect(slow()).toBe(0)
    vi.advanceTimersByTime(1)
    expect(slow()).toBe(1)
    finish('done')
    expect(await call).toBe('done')
    expect(slow()).toBe(0)
  })

  it('never counts a quick call', async () => {
    await trackSlow(Promise.resolve(1))
    vi.advanceTimersByTime(SLOW_AFTER_MS * 2)
    expect(slow()).toBe(0)
  })

  it('stops counting a slow call that fails, and passes the failure on', async () => {
    let fail!: (e: Error) => void
    const call = trackSlow(new Promise<never>((_, reject) => (fail = reject)))
    vi.advanceTimersByTime(SLOW_AFTER_MS)
    expect(slow()).toBe(1)
    fail(new Error('timed out'))
    await expect(call).rejects.toThrow('timed out')
    expect(slow()).toBe(0)
  })
})
