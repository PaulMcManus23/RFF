import { createFileRoute } from '@tanstack/react-router'
import { LadderPage } from '@/features/rff/ladder'

export const Route = createFileRoute('/_authenticated/')({
  component: LadderPage,
})
