import { createFileRoute, redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/auth-store'

// UI guard only: the API checks the admin role on every admin call.
export const Route = createFileRoute('/_authenticated/admin')({
  beforeLoad: () => {
    if (!useAuthStore.getState().session?.isAdmin) throw redirect({ to: '/' })
  },
})
