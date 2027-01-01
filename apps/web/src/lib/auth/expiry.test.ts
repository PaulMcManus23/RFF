import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore, type CoachSession } from '@/stores/auth-store'
import { GatewayError } from '@/lib/league/http-gateway'
import { isSignInExpired, signInExpired, whenSignInExpires } from './expiry'
import { NotLinkedError, refreshSession } from './index'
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

afterEach(() => useAuthStore.getState().signOut())

describe('an expired sign-in', () => {
  const expired = vi.fn()
  const claim = vi.fn()
  beforeEach(() => {
    expired.mockReset()
    claim.mockReset()
    whenSignInExpires({ askToSignIn: expired, askToClaim: claim })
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

  it('sends someone an admin has reset to claim a coach, not to sign in again', async () => {
    const reset = { ...provider(null, true), restore: () => Promise.reject(new NotLinkedError('alex@example.com')) }
    await refreshSession(reset)
    expect(useAuthStore.getState().session).toBeNull()
    expect(claim).toHaveBeenCalledTimes(1)
    expect(expired).not.toHaveBeenCalled()
  })

  it('is not assumed when the provider could not be asked', async () => {
    await refreshSession({ ...provider(null, true), restore: () => Promise.reject(new Error('No connection.')) })
    expect(useAuthStore.getState().session).toEqual(session)
    expect(claim).not.toHaveBeenCalled()
  })

  it('leaves a session the provider still knows, with its roles brought up to date', async () => {
    const renewed = { ...session, isAdmin: false }
    await refreshSession(provider(renewed, true))
    expect(useAuthStore.getState().session).toEqual(renewed)
    expect(expired).not.toHaveBeenCalled()
  })
})

describe('an expired sign-in the provider can renew', () => {
  const askToSignIn = vi.fn()
  const renew = vi.fn()
  /** A page load: the handlers are set afresh, while the browser's storage carries over. */
  const loadPage = () => whenSignInExpires({ askToSignIn, askToClaim: () => {}, renew })

  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    sessionStorage.clear()
    useAuthStore.getState().signIn(session)
    loadPage()
  })
  afterEach(() => vi.useRealTimers())

  it('is renewed once without asking, however many calls were turned away', () => {
    expect(signInExpired()).toBe(true)
    expect(signInExpired()).toBe(true)
    expect(renew).toHaveBeenCalledTimes(1)
    expect(askToSignIn).not.toHaveBeenCalled()
    expect(useAuthStore.getState().session).toEqual(session)
  })

  it('is tried again, without asking, when the browser never left the page', () => {
    signInExpired()
    vi.setSystemTime(Date.now() + 31 * 1000)
    expect(signInExpired()).toBe(true)
    expect(renew).toHaveBeenCalledTimes(2)
    expect(askToSignIn).not.toHaveBeenCalled()
  })

  it('asks when renewing has just been tried, so it cannot loop', () => {
    signInExpired()
    loadPage()
    expect(signInExpired()).toBe(false)
    expect(renew).toHaveBeenCalledTimes(1)
    expect(askToSignIn).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState().session).toBeNull()
  })

  it('is renewed again the next time it expires', () => {
    signInExpired()
    loadPage()
    vi.setSystemTime(Date.now() + 8 * 60 * 60 * 1000)
    signInExpired()
    expect(renew).toHaveBeenCalledTimes(2)
    expect(askToSignIn).not.toHaveBeenCalled()
  })

  it('stays signed out after signing out here', () => {
    useAuthStore.getState().signOut()
    signInExpired()
    expect(renew).not.toHaveBeenCalled()
  })

  it('stays signed out after signing out in another tab', () => {
    localStorage.removeItem('rff.session')
    signInExpired()
    expect(renew).not.toHaveBeenCalled()
    expect(askToSignIn).toHaveBeenCalledTimes(1)
  })
})
