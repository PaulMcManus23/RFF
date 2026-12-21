import { createFileRoute } from '@tanstack/react-router'
import { ScoresPage } from '@/features/rff/scores'

export const Route = createFileRoute('/_authenticated/scores/')({
  component: ScoresPage,
})
