import { createFileRoute } from '@tanstack/react-router'
import { AdminCoachesPage } from '@/features/rff/admin/coaches'

export const Route = createFileRoute('/_authenticated/admin/coaches/')({
  component: AdminCoachesPage,
})
