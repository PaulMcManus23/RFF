import { useLayout } from '@/context/layout-provider'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from '@/components/ui/sidebar'
import { useSeasonRole } from '@/lib/league/season-scope'
import { visibleNavGroups } from './data/sidebar-data'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'
import { SeasonSteps } from './season-steps'
import { SeasonSwitcher } from './season-switcher'

export function AppSidebar() {
  const { collapsible, variant } = useLayout()
  const { isAdmin } = useSeasonRole()
  return (
    <Sidebar collapsible={collapsible} variant={variant}>
      <SidebarHeader>
        <SeasonSwitcher />
        <SeasonSteps />
      </SidebarHeader>
      <SidebarContent>
        {visibleNavGroups(isAdmin).map((props) => (
          <NavGroup key={props.title} {...props} />
        ))}
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
