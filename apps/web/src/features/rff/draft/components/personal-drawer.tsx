import type { ReactNode } from 'react'
import { PanelLeft, PanelRight, X } from 'lucide-react'
import type { DrawerTab } from '@/stores/draft-drawer-store'
import type { PoolPlayer } from '@/lib/rff/list-rules'
import { cn } from '@/lib/utils'
import { useMediaQuery } from '@/hooks/use-media-query'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { LoadError } from '../../components/load-error'
import type { Drawer } from '../use-drawers'
import type { PersonalView } from '../use-personal-view'
import { MyPlayers } from './my-players'
import { WishList } from './wish-list'

type Props = {
  personal: PersonalView
  canPick: boolean
  onChoose: (p: PoolPlayer) => void
}

const pinIcon = { left: PanelLeft, right: PanelRight }

/** A drawer beside the board, so the player search stays usable. Wide screens only. */
export function DockedDrawer({ drawer, ...props }: Props & { drawer: Drawer }) {
  const PinIcon = pinIcon[drawer.pin.side]
  return (
    <aside
      aria-label={drawer.tabs.map((t) => t.label).join(' and ')}
      className={cn(
        'hidden w-80 shrink-0 flex-col pt-3 xl:flex 2xl:w-96',
        drawer.side === 'left' ? 'border-e' : 'border-s'
      )}
    >
      <DrawerTabs {...props} {...drawer}>
        <Button
          variant='ghost'
          size='icon'
          className='ms-auto size-8'
          onClick={drawer.pin.run}
          aria-label={drawer.pin.label}
          title={drawer.pin.label}
        >
          <PinIcon />
        </Button>
        <Button
          variant='ghost'
          size='icon'
          className='size-8'
          onClick={drawer.close}
          aria-label='Close the drawer'
          title='Close'
        >
          <X />
        </Button>
      </DrawerTabs>
    </aside>
  )
}

/** Both tabs in one drawer that slides over the page. Narrow screens only. */
export function SheetDrawer(props: Props) {
  // Below Tailwind's xl, where the docked drawers are hidden.
  const narrow = useMediaQuery('(width < 80rem)')
  const { sheet } = props.personal.drawers
  return (
    <Sheet
      open={narrow && sheet.open}
      onOpenChange={(open) => !open && sheet.close()}
    >
      <SheetContent
        className='w-full gap-0 sm:max-w-md'
        onEscapeKeyDown={(e) => {
          // Escape first finishes a note, or drops a player being moved, and leaves the drawer open.
          if ((e.target as Element).closest('input, [data-dragging=true]'))
            e.preventDefault()
        }}
      >
        <SheetHeader>
          <SheetTitle>Personal view</SheetTitle>
          <SheetDescription>Other coaches can't see this.</SheetDescription>
        </SheetHeader>
        <DrawerTabs {...props} {...sheet} />
      </SheetContent>
    </Sheet>
  )
}

function DrawerTabs({
  tabs,
  active,
  select,
  personal,
  canPick,
  onChoose,
  children,
}: Props &
  Pick<Drawer, 'tabs' | 'active' | 'select'> & { children?: ReactNode }) {
  const panels: Record<DrawerTab, ReactNode> = {
    wishes: (
      <WishList
        wishes={personal.wishes}
        canPick={canPick}
        onChoose={onChoose}
      />
    ),
    players: <MyPlayers positions={personal.positions} />,
  }
  return (
    <Tabs
      value={active}
      onValueChange={(v) => select(v as DrawerTab)}
      className='min-h-0 flex-1'
    >
      <div className='flex items-center gap-1 px-4'>
        <TabsList>
          {tabs.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {children}
      </div>
      {personal.problem && (
        <div className='p-4'>
          <LoadError message={personal.problem} />
        </div>
      )}
      {!personal.ready && !personal.problem && (
        <div className='p-4' role='status' aria-label='Loading your wish list'>
          <Skeleton className='h-40' />
        </div>
      )}
      {personal.ready &&
        tabs.map((t) => (
          <TabsContent
            key={t.id}
            value={t.id}
            className='flex min-h-0 flex-col data-[state=inactive]:hidden'
          >
            {panels[t.id]}
          </TabsContent>
        ))}
      {personal.ready && (
        <p
          role='status'
          className='border-t px-4 py-2 text-xs text-muted-foreground'
        >
          {personal.saved}
        </p>
      )}
    </Tabs>
  )
}
