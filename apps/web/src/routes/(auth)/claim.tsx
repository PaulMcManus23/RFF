import { createFileRoute, redirect } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { authProvider, NotLinkedError } from '@/lib/auth'
import { CheckingSignIn } from '@/features/auth/checking-sign-in'
import { ClaimPage } from '@/features/auth/claim'

/** The email of someone signed in without a coach. Null for anyone else, who has no business here. */
async function unlinkedEmail() {
  const { session, signIn } = useAuthStore.getState()
  if (session) return null
  try {
    const restored = await authProvider.restore()
    if (restored) signIn(restored)
  } catch (e) {
    if (e instanceof NotLinkedError) return e.email
    toast.error(e instanceof Error ? e.message : 'Could not sign you in.')
  }
  return null
}

export const Route = createFileRoute('/(auth)/claim')({
  beforeLoad: async () => {
    const email = await unlinkedEmail()
    if (email === null) throw redirect({ to: useAuthStore.getState().session ? '/' : '/sign-in' })
    return { email }
  },
  pendingComponent: CheckingSignIn,
  pendingMs: 200,
  pendingMinMs: 0,
  component: function Claim() {
    const { email } = Route.useRouteContext()
    const navigate = Route.useNavigate()
    // The app asks who's signed in again on the way in, which now finds their coach.
    return <ClaimPage email={email} onClaimed={() => void navigate({ to: '/', replace: true })} />
  },
})
