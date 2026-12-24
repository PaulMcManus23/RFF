import { useState } from 'react'
import { ChevronDown, Crown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { profileUrls } from '@/lib/rff/afl-profile'
import { resultOf } from '@/lib/rff/compute'
import type { Match, Season } from '@/lib/rff/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { CoachAvatar } from './coach-avatar'
import { Lineup } from './lineup'

type Props = {
  season: Season
  match: Match
  sow?: string[]
  defaultOpen?: boolean
  label?: string
}

export function MatchCard({ season, match, sow = [], defaultOpen = false, label }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const r = resultOf(season, match)
  const coach = (id: string) => season.coaches.find((c) => c.id === id)!
  const side = (id: string, total: number, align: 'start' | 'end') => {
    const c = coach(id)
    // Nobody loses a bye, so its team isn't greyed out.
    const won = r.winner === id || match.away === null
    return (
      <div className={cn('flex min-w-0 flex-1 items-center gap-2 sm:gap-3', align === 'end' && 'flex-row-reverse text-end')}>
        <CoachAvatar name={c.name} draftPosition={c.draftPosition} className='max-sm:hidden' />
        <div className='min-w-0'>
          <div className={cn('truncate font-semibold', !won && r.complete && !r.draw && 'text-muted-foreground')}>
            {c.name}
          </div>
          {sow.includes(id) && (
            <Badge variant='secondary' className='mt-0.5 gap-1'>
              <Crown className='size-3' /> SOW
            </Badge>
          )}
        </div>
        <div
          className={cn(
            'ms-auto shrink-0 text-2xl font-bold tabular-nums sm:text-3xl',
            align === 'end' && 'ms-0 me-auto',
            !won && r.complete && !r.draw && 'text-muted-foreground'
          )}
        >
          {r.complete ? total : total || '–'}
        </div>
      </div>
    )
  }
  return (
    <Card className='gap-0 py-0'>
      <CardContent className='p-0'>
        {label && <div className='border-b px-4 py-2 text-xs font-medium text-muted-foreground'>{label}</div>}
        <div className='flex items-center gap-2 p-3 sm:gap-3 sm:p-4'>
          {side(match.home, r.homeTotal, 'start')}
          <span className='shrink-0 text-xs font-medium text-muted-foreground'>{match.away === null ? 'BYE' : r.draw ? 'DRAW' : 'v'}</span>
          {match.away !== null && side(match.away, r.awayTotal, 'end')}
        </div>
        <Button
          variant='ghost'
          className='h-9 w-full rounded-none border-t text-xs text-muted-foreground'
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          {open ? 'Hide' : 'Show'} lineups
          <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </Button>
        {open && (
          <div className='grid gap-4 border-t p-4 sm:grid-cols-2 sm:gap-6'>
            <Lineup slots={match.homeLineup} scoring={season.settings.teamScoring} profileUrl={profileUrls(season)} />
            {match.away !== null && <Lineup slots={match.awayLineup} scoring={season.settings.teamScoring} profileUrl={profileUrls(season)} align='end' className='max-sm:[&_li]:flex-row max-sm:[&_li]:text-start' />}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
