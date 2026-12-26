import { Ban, ExternalLink } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { CoachAvatar } from '../../components/coach-avatar'
import { scoreStyle } from '../../components/counting'
import { CountingBadge } from '../../components/counting-badge'
import type { MatchSideVm } from '../use-score-entry'

type Props = { home: MatchSideVm; away: MatchSideVm | null; locked: boolean; entersStats: boolean }
type SlotVm = MatchSideVm['slots'][number]

export function MatchScoreCard({ home, away, locked, entersStats }: Props) {
  return (
    <Card className='@container gap-0 py-0'>
      <CardHeader className='flex flex-row items-center gap-3 border-b py-3'>
        <SideHeader side={home} />
        <span className='text-xs text-muted-foreground'>{away ? 'v' : 'Bye'}</span>
        {away && <SideHeader side={away} reverse />}
      </CardHeader>
      {/* Stat boxes go side by side only when the card has room, whatever the sidebar takes. */}
      <CardContent className={cn('grid gap-x-6 gap-y-4 p-4 [&>*]:min-w-0', entersStats ? '@2xl:grid-cols-2' : 'sm:grid-cols-2')}>
        <SlotList side={home} locked={locked} entersStats={entersStats} />
        {away && <SlotList side={away} locked={locked} entersStats={entersStats} />}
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

function SlotList({ side, locked, entersStats }: { side: MatchSideVm; locked: boolean; entersStats: boolean }) {
  return (
    <ol className='grid min-w-0 gap-1' aria-label={`${side.coach.name}'s team`}>
      <li className='text-xs font-medium text-muted-foreground'>{side.coach.name}</li>
      {side.carriedNote && <li className='text-xs text-muted-foreground italic'>{side.carriedNote}</li>}
      {side.slots.map((s) => (
        <li key={s.key} className={cn('relative flex items-center gap-2 text-sm', s.firstEmergency && 'mt-2 border-t border-dashed pt-2')}>
          <CountingBadge slot={s} />
          <PlayerCell slot={s} />
          {s.beaten && <span className='sr-only'>Doesn’t count</span>}
          {entersStats ? (
            <StatInputs slot={s} disabled={locked || !s.named} />
          ) : (
            <Input
              type='number'
              inputMode='numeric'
              min={0}
              disabled={locked || !s.named}
              value={s.points}
              onChange={(e) => s.setPoints(e.target.value)}
              className={cn('h-8 w-16 text-end tabular-nums', scoreStyle(s), s.dirty && 'border-primary ring-1 ring-primary/30')}
              aria-label={`${s.player} points`}
            />
          )}
        </li>
      ))}
    </ol>
  )
}

/** Who it is, whether they're ruled out, and what the AFL says once it's been asked. */
function PlayerCell({ slot }: { slot: SlotVm }) {
  return (
    <span className='min-w-0 flex-1'>
      <span className='flex min-w-0 items-center gap-1.5'>
        <PlayerMenu slot={slot} />
        {slot.dnp && (
          <Badge variant='secondary' className='px-1.5' title='Ruled that they did not play'>
            DNP
          </Badge>
        )}
      </span>
      {slot.theirs && (
        <span className='flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400'>
          {slot.theirs.text}
          <UseButton label={`Use the saved score for ${slot.player}`} onClick={slot.theirs.use} />
        </span>
      )}
      {slot.note && (
        <span className={cn('flex items-center gap-1.5 text-xs text-muted-foreground', slot.note.warn && 'text-amber-700 dark:text-amber-400')}>
          {slot.note.text}
          {slot.useAfl && (
            <UseButton label={`Use the AFL's score for ${slot.player}`} onClick={slot.useAfl} />
          )}
        </span>
      )}
    </span>
  )
}

function UseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type='button'
      onClick={onClick}
      aria-label={label}
      className='rounded border bg-background px-1.5 text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring'
    >
      Use
    </button>
  )
}

/** The player's name. For an admin it opens the did-not-play ruling, which is rarely needed. */
function PlayerMenu({ slot }: { slot: SlotVm }) {
  const name = cn('truncate', slot.dnp && 'line-through', (slot.dnp || !slot.named || slot.beaten || (slot.isEmergency && !slot.counts)) && 'text-muted-foreground')
  if (!slot.menu) return <span className={name}>{slot.named ? slot.player : 'Not named'}</span>
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(name, '-mx-1 rounded px-1 text-start outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent')}
      >
        {slot.player}
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start'>
        <DropdownMenuItem onSelect={slot.menu.toggleDnp}>
          <Ban /> {slot.menu.rule}
        </DropdownMenuItem>
        {slot.menu.profile && (
          <DropdownMenuItem asChild>
            <a href={slot.menu.profile} target='_blank' rel='noreferrer'>
              <ExternalLink /> AFL profile
            </a>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** One small box per stat the position scores, then the points they come to. */
function StatInputs({ slot, disabled }: { slot: SlotVm; disabled: boolean }) {
  return (
    <span className='flex items-center gap-1'>
      {slot.stats.map((st) => (
        <Input
          key={st.key}
          type='number'
          inputMode='numeric'
          min={0}
          disabled={disabled}
          value={st.value}
          placeholder={st.short}
          title={st.label}
          onChange={(e) => st.set(e.target.value)}
          className={cn('h-8 w-12 px-1 text-center tabular-nums', slot.dirty && 'border-primary ring-1 ring-primary/30')}
          aria-label={`${slot.player} ${st.label}`}
        />
      ))}
      <span className={cn('w-9 text-end tabular-nums', scoreStyle(slot))} aria-label={`${slot.player} points`}>
        {slot.pointsLabel}
      </span>
    </span>
  )
}
