import { createFileRoute } from '@tanstack/react-router'
import { MoneyPage } from '@/features/rff/money'

export const Route = createFileRoute('/_authenticated/money/')({
  component: MoneyPage,
})
