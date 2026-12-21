import { createFileRoute } from '@tanstack/react-router'
import { FinalsPage } from '@/features/rff/finals'

export const Route = createFileRoute('/_authenticated/finals/')({
  component: FinalsPage,
})
