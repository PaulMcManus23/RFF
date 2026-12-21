import { createFileRoute } from '@tanstack/react-router'
import { MyTeamPage } from '@/features/rff/my-team'

export const Route = createFileRoute('/_authenticated/my-team/')({
  component: MyTeamPage,
})
