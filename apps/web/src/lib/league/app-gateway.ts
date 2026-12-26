// Composition root: the one place that decides which gateway the app runs on.
import { useAuthStore } from '@/stores/auth-store'
import { authProvider } from '@/lib/auth'
import { fromJson } from '@/lib/rff/season-json'
import { STANDARD_STAT_POINTS } from '@/lib/rff/stat-scoring'
import type { Season } from '@/lib/rff/types'
import type { LeagueGateway } from './gateway'
import { createHttpGateway } from './http-gateway'
import { withLocalWishLists } from './local-wish-lists'
import { createPreviewGateway } from './preview-gateway'
import { trackedFetch } from './slow-requests'

/** Preview data: a season JSON from the importer in public/data (gitignored). */
async function loadSeasonJson(year: number): Promise<Season> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/season-${year}.json`)
  if (!res.ok) throw new Error(`No data for ${year}. Run the importer first.`)
  const season = fromJson(await res.json())
  // Exports made before stats existed: those seasons took points, at the standard values.
  const { scoreEntry = 'points', statPoints = STANDARD_STAT_POINTS } = season.settings as Partial<Season['settings']>
  return { ...season, settings: { ...season.settings, scoreEntry, statPoints } }
}

/** Preview data: the years the importer exported (seasons.json beside the season files). */
async function loadSeasonYears(): Promise<number[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/seasons.json`)
  if (!res.ok) throw new Error('No seasons. Run the importer first.')
  return res.json()
}

/** VITE_LEAGUE_GATEWAY=http talks to the API; anything else runs in memory on exported data. */
export function createAppGateway(): LeagueGateway {
  if (import.meta.env.VITE_LEAGUE_GATEWAY === 'http') {
    return withLocalWishLists(createHttpGateway({
      fetch: trackedFetch,
      headers: () => {
        const session = useAuthStore.getState().session
        return session ? authProvider.authHeaders(session) : {}
      },
    }))
  }
  return createPreviewGateway({
    load: loadSeasonJson,
    years: loadSeasonYears,
    currentUser: () => useAuthStore.getState().session?.name ?? 'Someone',
  })
}
