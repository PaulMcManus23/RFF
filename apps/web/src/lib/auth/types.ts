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
  /**
   * Signs in again without asking, when the provider can: leaves the page and comes back to
   * returnTo. The provider may still ask if its own sign-in has gone too.
   */
  renew?(returnTo: string): void
  /**
   * True when restore() returning null means the sign-in has gone (a redirect sign-in asks the
   * server). A PIN can't be restored, so its null means nothing.
   */
  knowsWhenSignedOut: boolean
  /**
   * Restore a session after a redirect or page load, if the provider has one. Throws a
   * NotLinkedError when someone is signed in but isn't linked to a coach.
   */
  restore(): Promise<CoachSession | null>
  /** Headers to add to API calls. */
  authHeaders(session: CoachSession): Record<string, string>
}
