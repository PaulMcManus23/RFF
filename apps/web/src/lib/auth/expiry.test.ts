import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore, type CoachSession } from '@/stores/auth-store'
import { GatewayError } from '@/lib/league/http-gateway'
import { isSignInExpired, signInExpired, whenSignInExpires } from './expiry'
import { refreshSession } from './index'
import type { AuthProvider } from './types'

const session: CoachSession = { coachId: 'alex', name: 'Alex', isAdmin: true, token: '' }
const provider = (restored: CoachSession | null, knowsWhenSignedOut: boolean): AuthProvider => ({
  kind: 'swa',
  options: [],
  usesPinForm: false,
  knowsWhenSignedOut,
  signIn: async () => null,
  signOut: async () => {},
  restore: async () => restored,
  authHeaders: () => ({}),
})

describe('an expired sign-in', () => {
  const expired = vi.fn()
  beforeEach(() => {
    expired.mockReset()
    whenSignInExpires(expired)
    useAuthStore.getState().signIn(session)
  })

  it('is a 401 from the API, nothing else', () => {
    expect(isSignInExpired(new GatewayError(401, 'x'))).toBe(true)
    expect(isSignInExpired(new GatewayError(403, 'x'))).toBe(false)
    expect(isSignInExpired(new Error('x'))).toBe(false)
  })

  it('forgets the saved session and sends people to sign in, once', () => {
    signInExpired()
    expect(useAuthStore.getState().session).toBeNull()
    expect(expired).toHaveBeenCalledTimes(1)
    signInExpired()
    expect(expired).toHaveBeenCalledTimes(1)
  })

  it('is found on refresh when the provider says nobody is signed in', async () => {
    await refreshSession(provider(null, true))
    expect(useAuthStore.getState().session).toBeNull()
    expect(expired).toHaveBeenCalledTimes(1)
  })

  it('is not assumed when the provider cannot tell (a PIN)', async () => {
    await refreshSession(provider(null, false))
    expect(useAuthStore.getState().session).toEqual(session)
    expect(expired).not.toHaveBeenCalled()
  })

  it('leaves a session the provider still knows, with its roles brought up to date', async () => {
    const renewed = { ...session, isAdmin: false }
    await refreshSession(provider(renewed, true))
    expect(useAuthStore.getState().session).toEqual(renewed)
    expect(expired).not.toHaveBeenCalled()
  })
})
