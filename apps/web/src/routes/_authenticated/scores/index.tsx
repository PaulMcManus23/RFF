import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { ScoresPage } from '@/features/rff/scores'

export const Route = createFileRoute('/_authenticated/scores/')({
  validateSearch: z.object({ round: z.number().int().optional() }),
  // Another round is a fresh page: scores typed for one can't end up in another.
  remountDeps: ({ search }) => search,
  component: ScoresPage,
})
