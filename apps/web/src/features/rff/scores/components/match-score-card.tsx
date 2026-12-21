import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { CoachAvatar } from '../../components/coach-avatar'
import type { MatchSideVm } from '../use-score-entry'

type Props = { home: MatchSideVm; away: MatchSideVm; locked: boolean; isAdmin: boolean }

export function MatchScoreCard({ home, away, locked, isAdmin }: Props) {
  return (
    <Card className='gap-0 py-0'>
      <CardHeader className='flex flex-row items-center gap-3 border-b py-3'>
        <SideHeader side={home} />
        <span className='text-xs text-muted-foreground'>v</span>
        <SideHeader side={away} reverse />
      </CardHeader>
      <CardContent className='grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2'>
        <SlotList side={home} locked={locked} isAdmin={isAdmin} />
        <SlotList side={away} locked={locked} isAdmin={isAdmin} />
      </CardContent>
    </Card>
  )
}

function SideHeader({ side, reverse }: { side: MatchSideVm; reverse?: boolean }) {
  return (
    <div className={cn('flex min-w-0 flex-1 items-center gap-2', reverse && 'flex-row-reverse text-end')}>
      <CoachAvatar name={side.coach.name} draftPosition={side.coach.draftPosition} size='sm' />
      <CardTitle className='truncate text-base'>{side.coach.name}</CardTitle>
      <span className={cn('text-xl font-bold tabular-nums', reverse ? 'me-auto' : 'ms-auto')}>{side.total}</span>
    </div>
  )
}

function SlotList({ side, locked, isAdmin }: { side: MatchSideVm; locked: boolean; isAdmin: boolean }) {
  return (
    <ol className='grid gap-1' aria-label={`${side.coach.name}'s team`}>
      <li className='text-xs font-medium text-muted-foreground'>{side.coach.name}</li>
      {side.carriedNote && <li className='text-xs text-muted-foreground italic'>{side.carriedNote}</li>}
      {side.slots.map((s) => (
        <li key={s.key} className={cn('flex items-center gap-2 text-sm', s.firstEmergency && 'mt-2 border-t border-dashed pt-2')}>
          <Badge variant={s.isEmergency ? 'outline' : 'secondary'} className='w-8 justify-center px-0'>
            {s.pos}
          </Badge>
          <span
            className={cn(
              'min-w-0 flex-1 truncate',
              s.dnp && 'text-muted-foreground line-through',
              s.isEmergency && !s.counts && 'text-muted-foreground'
            )}
          >
            {s.named ? s.player : <span className='text-muted-foreground'>Not named</span>}
          </span>
          {isAdmin && (
            <label className='flex items-center gap-1 text-xs text-muted-foreground' title='Admin ruling: did not play'>
              <Checkbox checked={s.dnp} disabled={locked} onCheckedChange={s.setDnp} aria-label={`${s.player} did not play`} />
              DNP
            </label>
          )}
          <Input
            type='number'
            inputMode='numeric'
            min={0}
            disabled={locked || !s.named}
            value={s.points}
            onChange={(e) => s.setPoints(e.target.value)}
            className={cn('h-8 w-16 text-end tabular-nums', s.dirty && 'border-primary ring-1 ring-primary/30')}
            aria-label={`${s.player} points`}
          />
        </li>
      ))}
    </ol>
  )
}
