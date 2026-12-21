import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { RoundsPage } from '@/features/rff/rounds'

export const Route = createFileRoute('/_authenticated/rounds/')({
  validateSearch: z.object({ round: z.number().int().optional() }),
  component: RoundsPage,
})
