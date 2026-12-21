import { Outlet } from '@tanstack/react-router'
import { useSeasonRole, useSeasonYear } from '@/lib/league/season-scope'
import { ForbiddenError } from '@/features/errors/forbidden'

/** Admin pages work on the season being shown, so the sign-in must be an admin in that season. */
export function AdminPages() {
  const { isLoading } = useSeasonYear()
  const { isAdmin } = useSeasonRole()
  if (isLoading) return null
  return isAdmin ? <Outlet /> : <ForbiddenError />
}
