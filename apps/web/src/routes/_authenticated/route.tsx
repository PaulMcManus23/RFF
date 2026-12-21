import { createFileRoute, redirect } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { authProvider } from '@/lib/auth'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'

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
  // Everything needs a signed-in coach (decision 3).
  beforeLoad: async ({ location }) => {
    if (!(await currentSession())) {
      throw redirect({ to: '/sign-in', search: { redirect: location.href } })
    }
  },
  component: AuthenticatedLayout,
})
