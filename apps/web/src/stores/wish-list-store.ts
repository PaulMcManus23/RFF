import { create } from 'zustand'
import type { Wish } from '@/lib/rff/wish-list'

const KEY = 'rff.wish-lists'

type Lists = Record<string, Wish[]>

/** Each coach has a list for each season, so people sharing a browser don't share a list. */
export const wishListKey = (year: number, coachId: string) =>
  `${year}|${coachId}`

function load(): Lists | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Lists) : {}
  } catch {
    return null
  }
}

/** Draft wish lists. They stay in this browser and never go to the API. */
export const useWishListStore = create<{
  lists: Lists
  update: (key: string, change: (list: Wish[]) => Wish[]) => void
}>()((set, get) => ({
  lists: load() ?? {},
  update: (key, change) => {
    // Start from what's stored: another tab may have changed it.
    const before = load() ?? get().lists
    const lists = { ...before, [key]: change(before[key] ?? []) }
    set({ lists })
    try {
      localStorage.setItem(KEY, JSON.stringify(lists))
    } catch {
      // storage unavailable (private mode): the list lasts for this tab only
    }
  },
}))
