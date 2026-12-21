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
