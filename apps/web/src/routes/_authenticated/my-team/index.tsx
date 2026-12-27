import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { MyTeamPage } from '@/features/rff/my-team'

export const Route = createFileRoute('/_authenticated/my-team/')({
  // Whose team (admins only) and which round; without them, your own for the next open round.
  validateSearch: z.object({ coach: z.string().optional(), round: z.number().int().optional() }),
  // Another team is a fresh page: nothing picked for one can end up in another.
  remountDeps: ({ search }) => search,
  component: MyTeamPage,
})
