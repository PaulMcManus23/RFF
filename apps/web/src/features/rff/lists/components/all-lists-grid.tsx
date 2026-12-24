import { cn } from '@/lib/utils'
import type { Season } from '@/lib/rff/types'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CoachAvatar } from '../../components/coach-avatar'
import { PlayerName } from '../../components/player-name'
import { useAllLists } from '../use-all-lists'

export function AllListsGrid({ season }: { season: Season }) {
  const cards = useAllLists(season)
  return (
    <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
      {cards.map(({ coach: c, entries, profileUrl, changesLabel, full }) => (
          <Card key={c.id} className='gap-3'>
            <CardHeader className='flex flex-row items-center gap-3'>
              <CoachAvatar name={c.name} draftPosition={c.draftPosition} />
              <div className='flex-1'>
                <CardTitle>{c.name}</CardTitle>
                <p className='text-xs text-muted-foreground'>Draft pick {c.draftPosition}</p>
              </div>
              <Badge variant={full ? 'destructive' : 'secondary'} className='tabular-nums'>
                {changesLabel}
              </Badge>
            </CardHeader>
            <CardContent>
              <ol className='divide-y text-sm'>
                {entries.map((p) => (
                  <li key={p.pick} className={cn('flex items-center gap-2 py-1', p.delisted && 'text-muted-foreground')}>
                    <span className={cn('w-6 text-xs tabular-nums', p.change ? 'font-semibold text-primary' : 'text-muted-foreground')}>
                      {p.pick}
                    </span>
                    <span className={cn('flex-1 truncate', p.delisted && 'line-through')}><PlayerName name={p.player} href={profileUrl(p)} /></span>
                    <span className='text-xs text-muted-foreground'>{p.club}</span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
      ))}
    </div>
  )
}
