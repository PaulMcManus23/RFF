import { create } from 'zustand'

const KEY = 'rff.draft-drawers'

export type DrawerSide = 'left' | 'right'
export type DrawerTab = 'wishes' | 'players'
type Sides = Record<DrawerTab, DrawerSide>

function load(): Sides {
  const sides: Sides = { wishes: 'right', players: 'right' }
  try {
    const saved = JSON.parse(
      localStorage.getItem(KEY) ?? '{}'
    ) as Partial<Sides>
    if (saved.wishes === 'left') sides.wishes = 'left'
    if (saved.players === 'left') sides.players = 'left'
  } catch {
    // storage unavailable or unreadable: both start on the right
  }
  return sides
}

/** Which side of the draft page each drawer tab is pinned to, remembered in this browser. */
export const useDraftDrawerStore = create<{
  sides: Sides
  pin: (tab: DrawerTab, side: DrawerSide) => void
}>()((set, get) => ({
  sides: load(),
  pin: (tab, side) => {
    const sides = { ...get().sides, [tab]: side }
    set({ sides })
    try {
      localStorage.setItem(KEY, JSON.stringify(sides))
    } catch {
      // storage unavailable (private mode): it lasts for this tab only
    }
  },
}))
