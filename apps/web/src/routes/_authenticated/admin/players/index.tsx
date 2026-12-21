import { createFileRoute } from '@tanstack/react-router'
import { AdminPlayersPage } from '@/features/rff/admin/players'

export const Route = createFileRoute('/_authenticated/admin/players/')({
  component: AdminPlayersPage,
})
