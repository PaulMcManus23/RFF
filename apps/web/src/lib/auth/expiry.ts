import { hasSavedSession, useAuthStore } from '@/stores/auth-store'
import { GatewayError } from '@/lib/league/http-gateway'

const RENEWED_AT = 'rff.renewed-at'

/** An expiry this soon after renewing means renewing didn't work, so ask instead of looping. */
const RENEW_AGAIN_AFTER_MS = 5 * 60 * 1000

type ExpiryHandlers = {
  /** Sends people to sign in again themselves. */
  askToSignIn: () => void
  /** Sends someone whose sign-in has no coach (any more) to say which one they are. */
  askToClaim: () => void
  /** Signs in again without asking, by leaving the page and coming back. Not every provider can. */
  renew?: () => void
}

let handlers: ExpiryHandlers | null = null
let renewing = false

// Going back from the provider's page can bring this page back as it was: it isn't renewing any more.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) renewing = false
})

/** What to do once a sign-in has gone (set by the composition root). */
export function whenSignInExpires(to: ExpiryHandlers) {
  handlers = to
  renewing = false
}

/** Notes a try at renewing. False when one was just made, or when it can't be noted (it could loop). */
function mayRenew() {
  try {
    const last = Number(sessionStorage.getItem(RENEWED_AT) ?? 0)
    if (Date.now() - last < RENEW_AGAIN_AFTER_MS) return false
    sessionStorage.setItem(RENEWED_AT, String(Date.now()))
    return true
  } catch {
    return false
  }
}

/** The API turned a call away because nobody is signed in any more. */
export const isSignInExpired = (error: unknown) => error instanceof GatewayError && error.status === 401

/**
 * The sign-in behind the saved session has gone. Usually it expired, so renew it and come back to
 * the same page. If that was just tried, the provider can't, or the person signed out in another
 * tab, forget the session and ask them to sign in. Does nothing when nobody is signed in.
 */
export function signInExpired() {
  const { session, signOut } = useAuthStore.getState()
  if (!session || renewing) return
  if (handlers?.renew && hasSavedSession() && mayRenew()) {
    renewing = true
    handlers.renew()
    return
  }
  signOut()
  handlers?.askToSignIn()
}

/** The sign-in is still good but an admin has reset its link: forget the session, and let them claim a coach. */
export function signInUnlinked() {
  const { session, signOut } = useAuthStore.getState()
  if (!session) return
  signOut()
  handlers?.askToClaim()
}
