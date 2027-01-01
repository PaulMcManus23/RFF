import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { whenSignInExpires } from '@/lib/auth/expiry'
import { useAuthStore } from '@/stores/auth-store'
import { GatewayError } from './http-gateway'
import { createQueryClient } from './query-client'

describe('the app query client', () => {
  const expired = vi.fn()
  beforeEach(() => {
    expired.mockReset()
    whenSignInExpires({ askToSignIn: expired, askToClaim: () => {} })
    useAuthStore.getState().signIn({ coachId: 'alex', name: 'Alex', isAdmin: false, token: '' })
  })
  afterEach(() => useAuthStore.getState().signOut())

  it('sends people to sign in again when a query gets a 401, without retrying it', async () => {
    const client = createQueryClient({ production: true })
    const fetch = vi.fn().mockRejectedValue(new GatewayError(401, 'Sign in first.'))

    await expect(client.fetchQuery({ queryKey: ['season', 2030], queryFn: fetch })).rejects.toThrow('Sign in first.')

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(expired).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState().session).toBeNull()
  })

  it('does the same when a save gets a 401', async () => {
    const client = createQueryClient({ production: true })
    const save = client.getMutationCache().build(client, {
      mutationFn: () => Promise.reject(new GatewayError(401, 'Sign in first.')),
    })

    await expect(save.execute(undefined)).rejects.toThrow()

    expect(expired).toHaveBeenCalledTimes(1)
  })

  describe('while the sign-in is being renewed', () => {
    const renew = vi.fn()
    beforeEach(() => {
      renew.mockReset()
      sessionStorage.clear()
      whenSignInExpires({ askToSignIn: expired, askToClaim: () => {}, renew })
      vi.useFakeTimers()
    })
    afterEach(() => vi.useRealTimers())

    it('keeps a query loading, with no error to show, and gets it once signed in again', async () => {
      const client = createQueryClient({ production: true })
      const fetch = vi.fn().mockRejectedValue(new GatewayError(401, 'Sign in first.'))
      const season = client.fetchQuery({ queryKey: ['season', 2030], queryFn: fetch })

      await vi.advanceTimersByTimeAsync(20_000)
      expect(client.getQueryState(['season', 2030])).toMatchObject({ status: 'pending', fetchStatus: 'fetching', error: null })
      expect(renew).toHaveBeenCalledTimes(1)
      expect(expired).not.toHaveBeenCalled()

      fetch.mockResolvedValue('the season')
      await vi.runAllTimersAsync()
      expect(await season).toBe('the season')
    })

    it('says a save failed, since the page comes back without it', async () => {
      const client = createQueryClient({ production: true })
      const save = client.getMutationCache().build(client, {
        mutationFn: () => Promise.reject(new GatewayError(401, 'Sign in first.')),
      })

      await expect(save.execute(undefined)).rejects.toThrow('Sign in first.')
      expect(renew).toHaveBeenCalledTimes(1)
    })
  })

  it('leaves the sign-in alone for other errors, and retries them in production', async () => {
    const client = createQueryClient({ production: true })
    const fetch = vi.fn().mockRejectedValue(new GatewayError(403, 'Not yours.'))
    vi.useFakeTimers()
    const done = client.fetchQuery({ queryKey: ['visits'], queryFn: fetch, retryDelay: 0 }).catch((e: unknown) => e)
    await vi.runAllTimersAsync()
    vi.useRealTimers()

    expect(await done).toMatchObject({ status: 403 })
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(expired).not.toHaveBeenCalled()
    expect(useAuthStore.getState().session).not.toBeNull()
  })
})
