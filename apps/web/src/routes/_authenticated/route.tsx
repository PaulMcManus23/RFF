import { z } from 'zod'
import {
  createFileRoute,
  redirect,
  retainSearchParams,
  useMatches,
} from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { authProvider, NotLinkedError } from '@/lib/auth'
import { SignedInLayout } from '@/components/layout/signed-in-layout'
import { CheckingSignIn } from '@/features/auth/checking-sign-in'

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /** Shown without the sidebar and header, for sharing on a screen. */
    fullScreen?: boolean
  }
}

/** The stored session, or one the sign-in provider can restore (e.g. after an SSO redirect). */
async function currentSession() {
  const { session, signIn } = useAuthStore.getState()
  if (session) return session
  try {
    const restored = await authProvider.restore()
    if (restored) signIn(restored)
    return restored
  } catch (e) {
    if (e instanceof NotLinkedError) throw redirect({ to: '/claim' })
    toast.error(e instanceof Error ? e.message : 'Could not sign you in.')
    return null
  }
}

export const Route = createFileRoute('/_authenticated')({
  // ?season=2025 shows a past (or coming) season; links keep it until the switcher changes it.
  // No season in the address means the current season.
  validateSearch: z.object({ season: z.number().int().optional() }),
  search: { middlewares: [retainSearchParams(['season'])] },
  // Everything needs a signed-in coach (decision 3).
  beforeLoad: async ({ location }) => {
    if (!(await currentSession())) {
      throw redirect({ to: '/sign-in', search: { redirect: location.href } })
    }
  },
  // Asking the provider who's signed in can take a while (the database may be asleep). A saved
  // session needs no asking, so it waits a moment before showing, and never holds up the page.
  pendingComponent: CheckingSignIn,
  pendingMs: 200,
  pendingMinMs: 0,
  component: function SignedIn() {
    const fullScreen = useMatches({
      select: (matches) => matches.some((m) => m.staticData.fullScreen),
    })
    return (
      <SignedInLayout
        season={Route.useSearch().season}
        fullScreen={fullScreen}
      />
    )
  },
})
