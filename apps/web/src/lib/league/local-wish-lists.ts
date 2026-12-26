import { adoptLocalWishes, type LocalWish } from '@/lib/rff/wish-list'
import type { LeagueGateway } from './gateway'

const KEY = 'rff.wish-lists'

const read = () =>
  JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, LocalWish[]>

/**
 * Wish lists were kept in the browser before the API had them. The first time a coach's jottings are
 * read in a browser that still has a list of theirs, it's added to the saved one, and only then
 * forgotten here. Remove this once every coach has opened their personal view on each device.
 */
export function withLocalWishLists(gateway: LeagueGateway): LeagueGateway {
  return {
    ...gateway,
    getJottings: async (year, coachId) => {
      const saved = await gateway.getJottings(year, coachId)
      const key = `${year}|${coachId}`
      let local: LocalWish[] | undefined
      try {
        local = read()[key]
      } catch {
        // storage unavailable or unreadable: nothing to bring over
      }
      if (!local) return saved
      const changes = adoptLocalWishes(saved, local)
      const all = changes.length
        ? await gateway.saveJottings(year, coachId, changes)
        : saved
      const { [key]: _, ...others } = read()
      localStorage.setItem(KEY, JSON.stringify(others))
      return all
    },
  }
}
