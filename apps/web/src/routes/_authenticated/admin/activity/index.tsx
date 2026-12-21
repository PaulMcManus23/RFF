import { createFileRoute } from '@tanstack/react-router'
import { AdminActivityPage } from '@/features/rff/admin/activity'

export const Route = createFileRoute('/_authenticated/admin/activity/')({
  component: AdminActivityPage,
})
