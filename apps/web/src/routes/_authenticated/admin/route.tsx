import { createFileRoute, redirect } from '@tanstack/react-router'
import { isAdminAnywhere, useAuthStore } from '@/stores/auth-store'
import { AdminPages } from '@/features/rff/admin/admin-pages'

// UI guard only: the API checks the admin role on every admin call.
export const Route = createFileRoute('/_authenticated/admin')({
  beforeLoad: () => {
    if (!isAdminAnywhere(useAuthStore.getState().session)) throw redirect({ to: '/' })
  },
  component: AdminPages,
})
