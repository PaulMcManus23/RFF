import type { CoachSession } from '@/stores/auth-store'

/**
 * Pluggable sign-in. The app only talks to this interface; which provider is used
 * is a build/deploy setting (VITE_AUTH_PROVIDER). The API resolves whatever identity
 * arrives (PIN token, Static Web Apps principal, or OIDC access token) to a coach.
 */
export type AuthProviderKind = 'pin' | 'swa' | 'oidc'

export type SignInRequest =
  | { kind: 'pin'; coachId: string; coachName: string; pin: string }
  | { kind: 'redirect'; provider?: string; returnTo?: string }

export interface AuthProvider {
  kind: AuthProviderKind
  /** Label for the sign-in button(s), e.g. "Sign in with Microsoft". */
  options: { id: string; label: string }[]
  /** True when the provider needs the coach picker + PIN form. */
  usesPinForm: boolean
  signIn(request: SignInRequest): Promise<CoachSession | null>
  signOut(): Promise<void>
  /** Restore a session after a redirect or page load, if the provider has one. */
  restore(): Promise<CoachSession | null>
  /** Headers to add to API calls. */
  authHeaders(session: CoachSession): Record<string, string>
}
