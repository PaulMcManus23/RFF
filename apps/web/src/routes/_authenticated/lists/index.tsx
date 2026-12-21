import { createFileRoute } from '@tanstack/react-router'
import { ListsPage } from '@/features/rff/lists'

export const Route = createFileRoute('/_authenticated/lists/')({
  component: ListsPage,
})
