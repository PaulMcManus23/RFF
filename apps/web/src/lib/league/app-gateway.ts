// Composition root: the one place that decides which gateway the app runs on.
import type { Season } from '@/lib/rff/types'
import { useAuthStore } from '@/stores/auth-store'
import type { LeagueGateway } from './gateway'
import { createPreviewGateway } from './preview-gateway'

/** Preview data: a season JSON from the importer in public/data (gitignored). */
async function loadSeasonJson(year: number): Promise<Season> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/season-${year}.json`)
  if (!res.ok) throw new Error(`No data for ${year}. Run the importer first.`)
  return res.json()
}

export function createAppGateway(): LeagueGateway {
  // TODO(api): when VITE_LEAGUE_GATEWAY === 'http', return createHttpGateway(authProvider)
  return createPreviewGateway({
    load: loadSeasonJson,
    currentUser: () => useAuthStore.getState().session?.name ?? 'Someone',
  })
}
