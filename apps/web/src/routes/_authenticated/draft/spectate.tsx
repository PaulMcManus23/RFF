import { createFileRoute } from '@tanstack/react-router'
import { SpectatorPage } from '@/features/rff/draft/spectator'

export const Route = createFileRoute('/_authenticated/draft/spectate')({
  staticData: { fullScreen: true },
  component: SpectatorPage,
})
