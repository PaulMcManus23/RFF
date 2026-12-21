import { createFileRoute } from '@tanstack/react-router'
import { DraftPage } from '@/features/rff/draft'

export const Route = createFileRoute('/_authenticated/draft/')({
  component: DraftPage,
})
