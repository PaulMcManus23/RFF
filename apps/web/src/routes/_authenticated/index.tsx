import { createFileRoute } from '@tanstack/react-router'
import { HomePage } from '@/features/rff/home'

export const Route = createFileRoute('/_authenticated/')({
  // Nothing but a spinner until it goes on to a page.
  staticData: { fullScreen: true },
  component: HomePage,
})
