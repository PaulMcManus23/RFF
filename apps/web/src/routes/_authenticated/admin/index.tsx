import { createFileRoute } from '@tanstack/react-router'
import { AdminSeasonPage } from '@/features/rff/admin/season'

export const Route = createFileRoute('/_authenticated/admin/')({
  component: AdminSeasonPage,
})
