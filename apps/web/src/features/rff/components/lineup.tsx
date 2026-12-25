import { cn } from '@/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { scoreStyle } from './counting'
import { CountingBadge } from './counting-badge'
import { PlayerName } from './player-name'
import type { LineupSlot } from './use-match-card'

type Props = { slots: LineupSlot[]; align?: 'start' | 'end'; className?: string }

/** A coach's named players, with the scores that count standing out. */
export function Lineup({ slots, align = 'start', className }: Props) {
  return (
    <ol className={cn('divide-y text-sm', className)}>
      {slots.map((s) => (
        <li
          key={s.key}
          className={cn(
            'relative flex items-center gap-2 py-1.5',
            align === 'end' && 'flex-row-reverse text-end',
            s.firstEmergency && 'border-t-2 border-dashed'
          )}
        >
          <CountingBadge slot={s} />
          <span className={cn('min-w-0 flex-1 truncate', s.muted && 'text-muted-foreground', s.ruledOut && 'line-through')}>
            <PlayerName name={s.player} href={s.profile} />
            {s.club && <span className='ms-1 text-xs text-muted-foreground'>{s.club}</span>}
          </span>
          {s.note && (
            <Tooltip>
              <TooltipTrigger className='text-xs text-primary underline decoration-dotted'>note</TooltipTrigger>
              <TooltipContent>{s.note}</TooltipContent>
            </Tooltip>
          )}
          {s.beaten && <span className='sr-only'>Doesn’t count</span>}
          <span className={cn('w-8 shrink-0 text-end tabular-nums', scoreStyle(s), s.muted && 'text-muted-foreground')}>{s.pointsLabel}</span>
        </li>
      ))}
    </ol>
  )
}
