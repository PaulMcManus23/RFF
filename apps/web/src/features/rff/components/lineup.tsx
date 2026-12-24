import { ArrowDownRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ProfileUrl } from '@/lib/rff/afl-profile'
import { scoreLineup } from '@/lib/rff/compute'
import type { Slot, TeamScoring } from '@/lib/rff/types'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { PlayerName } from './player-name'

type Props = {
  scoring?: TeamScoring
  slots: Slot[]
  profileUrl?: ProfileUrl
  align?: 'start' | 'end'
  className?: string
}

/** A coach's 12 named players; emergencies that came in are highlighted. */
export function Lineup({ slots, scoring, profileUrl, align = 'start', className }: Props) {
  const { slots: scored } = scoreLineup(slots, scoring)
  return (
    <ol className={cn('divide-y text-sm', className)}>
      {scored.map((s, i) => {
        const emergency = s.pos.length === 2
        const out = !emergency && !s.counts
        const cameIn = emergency && s.counts
        return (
          <li
            key={i}
            className={cn(
              'flex items-center gap-2 py-1.5',
              align === 'end' && 'flex-row-reverse text-end',
              emergency && !cameIn && 'text-muted-foreground',
              i === 8 && 'border-t-2 border-dashed'
            )}
          >
            <span
              className={cn(
                'w-7 shrink-0 rounded border text-center text-[11px] font-semibold',
                cameIn && 'border-primary bg-primary text-primary-foreground'
              )}
            >
              {s.pos}
            </span>
            <span className={cn('min-w-0 flex-1 truncate', out && 'text-muted-foreground line-through')}>
              <PlayerName name={s.player} href={profileUrl?.(s)} />
              {s.club && <span className='ms-1 text-xs text-muted-foreground'>{s.club}</span>}
            </span>
            {s.note && (
              <Tooltip>
                <TooltipTrigger className='text-xs text-primary underline decoration-dotted'>note</TooltipTrigger>
                <TooltipContent>{s.note}</TooltipContent>
              </Tooltip>
            )}
            {cameIn && <ArrowDownRight className='size-3.5 text-primary' aria-label='came in' />}
            <span className='w-8 shrink-0 text-end font-semibold tabular-nums'>
              {s.points === null ? (out ? 'DNP' : '–') : s.dnp ? 'DNP' : s.points}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
