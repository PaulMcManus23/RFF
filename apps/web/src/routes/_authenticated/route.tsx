import { z } from 'zod'
import {
  createFileRoute,
  redirect,
  retainSearchParams,
  useMatches,
} from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { authProvider } from '@/lib/auth'
import { SignedInLayout } from '@/components/layout/signed-in-layout'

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
