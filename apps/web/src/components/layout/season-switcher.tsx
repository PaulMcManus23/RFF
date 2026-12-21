import { Check, ChevronsUpDown } from 'lucide-react'
import { Logo } from '@/assets/logo'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { useSeasonSwitcher } from './use-season-switcher'

export function SeasonSwitcher() {
  const { isMobile } = useSidebar()
  const view = useSeasonSwitcher()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size='lg'
              aria-label='Switch season'
              className='data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground'
            >
              <div className='flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground'>
                <Logo className='size-7' />
              </div>
              <div className='grid flex-1 text-start text-sm leading-tight'>
                <span className='truncate font-semibold'>RFF · {view.title}</span>
                <span className='truncate text-xs text-muted-foreground'>{view.subtitle}</span>
              </div>
              <ChevronsUpDown className='ms-auto size-4' />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className='w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg'
            align='start'
            side={isMobile ? 'bottom' : 'right'}
            sideOffset={4}
          >
            <DropdownMenuLabel className='text-xs text-muted-foreground'>Seasons</DropdownMenuLabel>
            {view.options.map((o) => (
              <DropdownMenuItem key={o.year} onClick={() => view.choose(o.year)} className='gap-2 p-2'>
                <span className='font-medium'>{o.label}</span>
                <span className='text-xs text-muted-foreground'>{o.note}</span>
                {o.selected && <Check className='ms-auto size-4' />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
