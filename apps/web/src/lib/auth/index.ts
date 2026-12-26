import { useAuthStore } from '@/stores/auth-store'
import { signInExpired, signInUnlinked } from './expiry'
import { NotLinkedError } from './not-linked'
import { pinProvider } from './pin-provider'
import { swaProvider } from './swa-provider'
import type { AuthProvider, AuthProviderKind } from './types'

const providers: Partial<Record<AuthProviderKind, AuthProvider>> = {
  pin: pinProvider,
  swa: swaProvider,
  // oidc: OAuth 2.0 / OpenID Connect (e.g. Entra External ID with Google + email codes),
  // added once the provider is chosen.
}

export const authProvider: AuthProvider =
  providers[(import.meta.env.VITE_AUTH_PROVIDER as AuthProviderKind) ?? 'pin'] ??
  pinProvider

export { NotLinkedError } from './not-linked'
export type { AuthProvider, AuthProviderKind, SignInRequest } from './types'

/**
 * Asks the sign-in provider who's signed in again, so new seasons and roles show up (a session
 * is kept between visits). When the provider says nobody is signed in any more, the saved
 * session has expired: see signInExpired. When it says they aren't linked to a coach, an admin has
 * reset them: see signInUnlinked. Providers that can't restore leave it be.
 */
export async function refreshSession(provider: AuthProvider = authProvider) {
  try {
    const session = await provider.restore()
    if (session) useAuthStore.getState().signIn(session)
    else if (provider.knowsWhenSignedOut) signInExpired()
  } catch (e) {
    if (e instanceof NotLinkedError) signInUnlinked()
    // Otherwise keep the session we have: the API still checks every call.
  }
}
