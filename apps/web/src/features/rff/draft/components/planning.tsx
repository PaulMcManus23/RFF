import { Star } from 'lucide-react'
import type { PoolPlayer } from '@/lib/rff/list-rules'
import type { Season } from '@/lib/rff/types'
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { PersonalView } from '../use-personal-view'
import { PersonalBody } from './personal-body'
import { PickPanel } from './pick-panel'
import { WishList } from './wish-list'

type Props = {
  season: Season
  players: { heading: string; note: string }
  /** Null for someone who isn't coaching: they see just the players. */
  personal: PersonalView | null
  onChoose: (p: PoolPlayer) => void
}

/** A tab's panel on a narrow screen, half the page on a wide one. */
const pane =
  'min-w-0 max-lg:data-[state=inactive]:hidden xl:flex xl:min-h-0 xl:flex-col'

/**
 * The draft page before the draft opens: the AFL players beside the coach's wish list, or a tab each
 * on a narrow screen. Both stay mounted, so changing tab keeps the search.
 */
export function Planning({ season, players, personal, onChoose }: Props) {
  const search = (
    <PickPanel
      season={season}
      {...players}
      canPick={false}
      onChoose={onChoose}
      wishes={personal?.ready ? personal.wishes : undefined}
      fill
    />
  )
  if (!personal)
    return (
      <div className='xl:flex xl:min-h-0 xl:flex-1 xl:flex-col'>{search}</div>
    )

  return (
    <Tabs
      defaultValue='players'
      className='gap-4 lg:flex-row lg:items-start xl:min-h-0 xl:flex-1 xl:items-stretch'
    >
      <TabsList className='w-full lg:hidden'>
        <TabsTrigger value='players'>Players</TabsTrigger>
        <TabsTrigger value='wishes'>{personal.wishesLabel}</TabsTrigger>
      </TabsList>
      <TabsContent forceMount value='players' className={pane}>
        {search}
      </TabsContent>
      <TabsContent forceMount value='wishes' className={pane}>
        <Card className='gap-3 pb-0 xl:min-h-0 xl:flex-1'>
          <CardHeader className='px-4'>
            <CardTitle className='flex items-center gap-2'>
              <Star className='size-5 text-primary' /> Wish list
            </CardTitle>
            <CardDescription>Other coaches can't see this.</CardDescription>
          </CardHeader>
          <PersonalBody personal={personal}>
            <WishList
              wishes={personal.wishes}
              canPick={false}
              onChoose={onChoose}
            />
          </PersonalBody>
        </Card>
      </TabsContent>
    </Tabs>
  )
}
