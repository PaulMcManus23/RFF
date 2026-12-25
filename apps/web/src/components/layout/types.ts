import { type LinkProps } from '@tanstack/react-router'

type BaseNavItem = {
  title: string
  badge?: string
  icon?: React.ElementType
}

type NavLink = BaseNavItem & {
  url: LinkProps['to'] | (string & {})
  /** Outside the app (not one of its routes), so it opens in a new tab. */
  newTab?: boolean
  items?: never
}

type NavCollapsible = BaseNavItem & {
  items: (BaseNavItem & { url: LinkProps['to'] | (string & {}) })[]
  url?: never
  newTab?: never
}

type NavItem = NavCollapsible | NavLink

type NavGroup = {
  title: string
  /** Only shown to league admins. */
  adminOnly?: boolean
  items: NavItem[]
}

export type { NavGroup, NavItem, NavCollapsible, NavLink }
