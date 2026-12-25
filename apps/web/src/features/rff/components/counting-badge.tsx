import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { scoreStyle, type Standing } from './counting'

/** A player's position: solid when their score counts. */
export function CountingBadge({ slot }: { slot: Standing }) {
  return (
    <Badge
      variant={slot.counts ? 'default' : slot.isEmergency || slot.beaten ? 'outline' : 'secondary'}
      className={cn('w-8 justify-center px-0', slot.beaten && 'text-muted-foreground')}
    >
      {slot.pos}
    </Badge>
  )
}

const counting: Standing = { pos: 'M', isEmergency: false, counts: true, beaten: false }
const beaten: Standing = { ...counting, counts: false, beaten: true }

/** What the badges and scores mean. */
export function CountingKey({ rule }: { rule: string }) {
  return (
    <p className='mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
      <span className='flex items-center gap-1.5'>
        <CountingBadge slot={counting} /> <span className={cn('text-foreground', scoreStyle(counting))}>30</span> Counts: {rule}
      </span>
      <span className='flex items-center gap-1.5'>
        <CountingBadge slot={beaten} /> <span className={scoreStyle(beaten)}>12</span> Doesn’t count
      </span>
    </p>
  )
}
