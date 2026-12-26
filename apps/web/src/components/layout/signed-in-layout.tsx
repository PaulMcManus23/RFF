import { Outlet } from '@tanstack/react-router'
import { useRefreshSession } from '@/lib/auth/use-refresh-session'
import { ChosenSeasonProvider } from '@/lib/league/chosen-season'
import { useLiveUpdates } from '@/lib/league/hooks'
import { AuthenticatedLayout } from './authenticated-layout'

type Props = { season: number | undefined; fullScreen?: boolean }

/**
 * The signed-in app, showing the season the address names (if any). A full-screen page is on its
 * own, without the sidebar. Live updates and the sign-in check start here, not in either layout, so
 * going from one to the other doesn't start them again.
 */
export function SignedInLayout({ season, fullScreen = false }: Props) {
  useLiveUpdates()
  useRefreshSession()
  return (
    <ChosenSeasonProvider year={season}>
      {fullScreen ? <Outlet /> : <AuthenticatedLayout />}
    </ChosenSeasonProvider>
  )
}
