import { createFileRoute } from '@tanstack/react-router'
import { HomePage } from '@/features/rff/home'

export const Route = createFileRoute('/_authenticated/')({
  component: HomePage,
})
