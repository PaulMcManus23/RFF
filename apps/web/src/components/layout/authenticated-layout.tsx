import { Outlet } from '@tanstack/react-router'
import { getCookie } from '@/lib/cookies'
import { useLiveUpdates } from '@/lib/league/hooks'
import { useRefreshSession } from '@/lib/auth/use-refresh-session'
import { cn } from '@/lib/utils'
import { useFullScreenStore } from '@/stores/full-screen-store'
import { LayoutProvider } from '@/context/layout-provider'
import { SearchProvider } from '@/context/search-provider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { SeasonBanner } from '@/components/layout/season-banner'
import { SkipToMain } from '@/components/skip-to-main'

type AuthenticatedLayoutProps = {
  children?: React.ReactNode
}

export function AuthenticatedLayout({ children }: AuthenticatedLayoutProps) {
  const defaultOpen = getCookie('sidebar_state') !== 'false'
  const fullScreen = useFullScreenStore((s) => s.on)
  useLiveUpdates()
  useRefreshSession()
  return (
    <SearchProvider>
      <LayoutProvider>
        <SidebarProvider defaultOpen={defaultOpen}>
          <SkipToMain />
          {!fullScreen && <AppSidebar />}
          <SidebarInset
            className={cn(
              // Set content container, so we can use container queries
              '@container/content',

              // If layout is fixed, set the height
              // to 100svh to prevent overflow
              'has-data-[layout=fixed]:h-svh',

              // If layout is fixed and sidebar is inset,
              // set the height to 100svh - spacing (total margins) to prevent overflow
              'peer-data-[variant=inset]:has-data-[layout=fixed]:h-[calc(100svh-(var(--spacing)*4))]',

              // A page that fits the window on a wide screen, and scrolls as usual on a narrow one
              'xl:has-data-[layout=fit]:h-svh',
              'xl:peer-data-[variant=inset]:has-data-[layout=fit]:h-[calc(100svh-(var(--spacing)*4))]'
            )}
          >
            <SeasonBanner />
            {children ?? <Outlet />}
          </SidebarInset>
        </SidebarProvider>
      </LayoutProvider>
    </SearchProvider>
  )
}
