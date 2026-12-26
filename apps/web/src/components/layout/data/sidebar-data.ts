import {
  CalendarDays,
  ClipboardList,
  History,
  Shirt,
  Trophy,
  Users,
  Wallet,
  ListOrdered,
  Grid3x3,
  PencilLine,
  Settings2,
  UserCog,
  Contact,
  ScrollText,
  CalendarRange,
  BookOpen,
} from 'lucide-react'
import { type NavGroup } from '../types'

export const navGroups: NavGroup[] = [
  {
    title: 'Season',
    items: [
      { title: 'Ladder', url: '/ladder', icon: ListOrdered },
      { title: 'Rounds', url: '/rounds', icon: CalendarDays },
      { title: 'Enter scores', url: '/scores', icon: PencilLine },
      { title: 'Finals', url: '/finals', icon: Trophy },
      { title: 'Draft', url: '/draft', icon: Grid3x3 },
    ],
  },
  {
    title: 'Coaches',
    items: [
      { title: 'My team', url: '/my-team', icon: Shirt },
      { title: 'Lists', url: '/lists', icon: Users },
      { title: 'Money', url: '/money', icon: Wallet },
    ],
  },
  {
    title: 'League',
    items: [
      { title: 'History', url: '/history', icon: History },
      { title: 'Rules', url: '/rules', icon: ClipboardList },
    ],
  },
  {
    title: 'Admin',
    adminOnly: true,
    items: [
      { title: 'Season setup', url: '/admin', icon: Settings2 },
      { title: 'Coaches', url: '/admin/coaches', icon: UserCog },
      { title: 'Fixture', url: '/admin/fixture', icon: CalendarRange },
      { title: 'AFL players', url: '/admin/players', icon: Contact },
      { title: 'Activity log', url: '/admin/activity', icon: ScrollText },
      // Built into the deployed site (pnpm build:swa), so there's nothing there in local dev.
      { title: 'Storybook', url: '/storybook/', icon: BookOpen, newTab: true },
    ],
  },
]

/** Nav groups the signed-in coach may see. */
export const visibleNavGroups = (isAdmin: boolean) => navGroups.filter((g) => !g.adminOnly || isAdmin)
