import { profileUrls } from '@/lib/rff/afl-profile'
import { changesUsed } from '@/lib/rff/list-rules'
import type { Season } from '@/lib/rff/types'

/** One card per coach with their list and how many changes they've used. */
export function useAllLists(season: Season) {
  const allowed = season.settings.changesAllowed
  const profileUrl = profileUrls(season)
  return season.coaches.map((coach) => {
    const entries = season.lists[coach.id] ?? []
    const used = changesUsed(entries)
    return { coach, entries, profileUrl, changesLabel: `${used}/${allowed} changes`, full: used >= allowed }
  })
}
