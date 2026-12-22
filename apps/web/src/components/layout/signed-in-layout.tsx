import { Outlet } from '@tanstack/react-router'
import { useRefreshSession } from '@/lib/auth/use-refresh-session'
import { ChosenSeasonProvider } from '@/lib/league/chosen-season'
import { useLiveUpdates } from '@/lib/league/hooks'
import { AuthenticatedLayout } from './authenticated-layout'

type Props = { season: number | undefined; fullScreen?: boolean }

/** The signed-in app, showing the season the address names (if any). */
export function SignedInLayout({ season, fullScreen = false }: Props) {
  return (
    <ChosenSeasonProvider year={season}>
      {fullScreen ? <FullScreen /> : <AuthenticatedLayout />}
    </ChosenSeasonProvider>
  )
}

/** A page on its own, kept as current as the rest of the app. */
function FullScreen() {
  useLiveUpdates()
  useRefreshSession()
  return <Outlet />
}
