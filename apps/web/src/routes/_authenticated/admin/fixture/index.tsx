import { createFileRoute } from '@tanstack/react-router'
import { AdminFixturePage } from '@/features/rff/admin/fixture'

export const Route = createFileRoute('/_authenticated/admin/fixture/')({
  component: AdminFixturePage,
})
