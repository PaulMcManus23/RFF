import { useAuthStore } from '@/stores/auth-store'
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

export type { AuthProvider, AuthProviderKind, SignInRequest } from './types'

/**
 * Asks the sign-in provider who's signed in again, so new seasons and roles show up (a session
 * is kept between visits). Providers that can't restore leave the session as it is.
 */
export async function refreshSession() {
  try {
    const session = await authProvider.restore()
    if (session) useAuthStore.getState().signIn(session)
  } catch {
    // Keep the session we have: the API still checks every call.
  }
}
