import { useQuery } from '@tanstack/react-query'
import type { Season } from './types'

/**
 * Preview data source: a season JSON produced by the importer and dropped into
 * public/data (gitignored, the league's data never goes into this public repo).
 * Will be replaced by calls to the RFF API.
 */
export function useSeason(year = 2026) {
  return useQuery({
    queryKey: ['season', year],
    queryFn: async (): Promise<Season> => {
      const res = await fetch(`${import.meta.env.BASE_URL}data/season-${year}.json`)
      if (!res.ok) throw new Error(`No data for ${year}. Run the importer first.`)
      return res.json()
    },
    staleTime: Infinity,
  })
}
