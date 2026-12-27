import { Link } from '@tanstack/react-router'
import { ChevronDown, Crown, Pencil } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { CoachAvatar } from './coach-avatar'
import { Lineup } from './lineup'
import { useMatchCard, type MatchCardInput, type MatchCardSide } from './use-match-card'

export function MatchCard({ label, ...input }: MatchCardInput & { label?: string }) {
  const vm = useMatchCard(input)
  return (
    <Card className='gap-0 py-0'>
      <CardContent className='p-0'>
        {label && <div className='border-b px-4 py-2 text-xs font-medium text-muted-foreground'>{label}</div>}
        <div className='flex items-center gap-2 p-3 sm:gap-3 sm:p-4'>
          <Side side={vm.home} />
          <span className='shrink-0 text-xs font-medium text-muted-foreground'>{vm.middle}</span>
          {vm.away && <Side side={vm.away} reverse />}
        </div>
        <Button
          variant='ghost'
          className='h-9 w-full rounded-none border-t text-xs text-muted-foreground'
          onClick={vm.toggle}
          aria-expanded={vm.open}
        >
          {vm.toggleLabel}
          <ChevronDown className={cn('size-4 transition-transform', vm.open && 'rotate-180')} />
        </Button>
        {vm.open && (
          <div className='grid gap-4 border-t p-4 sm:grid-cols-2 sm:gap-6 [&>*]:min-w-0'>
            {vm.home.noTeam ? <NoTeam text={vm.home.noTeam} /> : <Lineup slots={vm.home.lineup} />}
            {vm.away &&
              (vm.away.noTeam ? (
                <NoTeam text={vm.away.noTeam} className='sm:text-end' />
              ) : (
                <Lineup slots={vm.away.lineup} align='end' className='max-sm:[&_li]:flex-row max-sm:[&_li]:text-start' />
              ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function NoTeam({ text, className }: { text: string; className?: string }) {
  return <p className={cn('text-sm text-muted-foreground', className)}>{text}</p>
}

function Side({ side, reverse }: { side: MatchCardSide; reverse?: boolean }) {
  return (
    <div className={cn('flex min-w-0 flex-1 items-center gap-2 sm:gap-3', reverse && 'flex-row-reverse text-end')}>
      <CoachAvatar name={side.name} draftPosition={side.draftPosition} className='max-sm:hidden' />
      <div className='min-w-0'>
        <div className={cn('truncate font-semibold', side.lost && 'text-muted-foreground')}>{side.name}</div>
        {side.sow && (
          <Badge variant='secondary' className='mt-0.5 gap-1'>
            <Crown className='size-3' /> SOW
          </Badge>
        )}
      </div>
      {side.edit && (
        <Button asChild variant='ghost' size='icon' className='size-8 shrink-0 text-muted-foreground'>
          <Link to='/my-team' search={side.edit.search} aria-label={side.edit.label} title={side.edit.label}>
            <Pencil />
          </Link>
        </Button>
      )}
      <div
        className={cn(
          'shrink-0 text-2xl font-bold tabular-nums sm:text-3xl',
          reverse ? 'me-auto' : 'ms-auto',
          side.lost && 'text-muted-foreground'
        )}
      >
        {side.total}
      </div>
    </div>
  )
}
