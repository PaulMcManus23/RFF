import { useAuthStore } from '@/stores/auth-store'
import { GatewayError } from '@/lib/league/http-gateway'

let onExpired: (() => void) | null = null

/** What to do once a sign-in has gone (the composition root sends people to sign in again). */
export function whenSignInExpires(handler: () => void) {
  onExpired = handler
}

/** The API turned a call away because nobody is signed in any more. */
export const isSignInExpired = (error: unknown) => error instanceof GatewayError && error.status === 401

/**
 * The sign-in behind the saved session has gone (it expired, or was signed out elsewhere).
 * Forget the session and hand over to whenSignInExpires, so people can sign in again instead of
 * looking at errors. Does nothing when nobody is signed in, so it can't loop.
 */
export function signInExpired() {
  const { session, signOut } = useAuthStore.getState()
  if (!session) return
  signOut()
  onExpired?.()
}
