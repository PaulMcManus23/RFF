import { ChosenSeasonProvider } from '@/lib/league/chosen-season'
import { AuthenticatedLayout } from './authenticated-layout'

/** The signed-in app, showing the season the address names (if any). */
export function SignedInLayout({ season }: { season: number | undefined }) {
  return (
    <ChosenSeasonProvider year={season}>
      <AuthenticatedLayout />
    </ChosenSeasonProvider>
  )
}
