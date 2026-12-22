import { useState } from 'react'
import {
  useDraftDrawerStore,
  type DrawerSide,
  type DrawerTab,
} from '@/stores/draft-drawer-store'

const TABS: { id: DrawerTab; label: string }[] = [
  { id: 'wishes', label: 'Wish list' },
  { id: 'players', label: 'My players' },
]
const OPEN = { left: false, right: false }

/** The personal view's drawers: a tab each for the wish list and the coach's players, on either side. */
export function useDrawers() {
  const { sides, pin } = useDraftDrawerStore()
  const [closed, setClosed] = useState(OPEN)
  /** The tab chosen last: it's in front when both share a drawer. */
  const [front, setFront] = useState<DrawerTab>('wishes')

  const tabsOn = (side: DrawerSide) => TABS.filter((t) => sides[t.id] === side)
  const activeOf = (tabs: typeof TABS) =>
    (tabs.find((t) => t.id === front) ?? tabs[0]).id

  const drawer = (side: DrawerSide) => {
    const tabs = tabsOn(side)
    if (!tabs.length || closed[side]) return null
    const active = activeOf(tabs)
    const other: DrawerSide = side === 'left' ? 'right' : 'left'
    return {
      side,
      tabs,
      active,
      select: setFront,
      pin: {
        side: other,
        label: `Pin ${other}`,
        run: () => {
          pin(active, other)
          setFront(active)
          setClosed({ ...closed, [other]: false })
        },
      },
      close: () => setClosed({ ...closed, [side]: true }),
    }
  }

  const left = drawer('left')
  const right = drawer('right')
  const hidden = TABS.filter((t) => closed[sides[t.id]])
  return {
    left,
    right,
    /** On a narrow screen both tabs share one drawer that slides over the page. */
    sheet: {
      open: !!left || !!right,
      tabs: TABS,
      active: activeOf(TABS),
      select: setFront,
      close: () => setClosed({ left: true, right: true }),
    },
    /** Names the tabs in closed drawers, for the button that brings them back. */
    hidden: hidden.length ? hidden.map((t) => t.label).join(' and ') : null,
    show: () => setClosed(OPEN),
  }
}

export type Drawers = ReturnType<typeof useDrawers>
export type Drawer = NonNullable<Drawers['left']>
