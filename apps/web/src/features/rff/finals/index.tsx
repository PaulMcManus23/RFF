import { Trophy } from 'lucide-react'
import { resultOf } from '@/lib/rff/compute'
import type { Match, Season } from '@/lib/rff/types'
import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import { CoachAvatar } from '../components/coach-avatar'
import { CountingKey } from '../components/counting-badge'
import { MatchCard } from '../components/match-card'
import { NotStarted } from '../components/not-started'
import { PageShell } from '../components/page-shell'
import { useFinalsPage } from './use-finals-page'

function BracketGame({
  season,
  match,
  note,
}: {
  season: Season
  match: Match
  note: string
}) {
  const r = resultOf(season, match)
  const row = (id: string, score: number) => {
    const c = season.coaches.find((x) => x.id === id)!
    const won = r.winner === id
    return (
      <div
        className={cn(
          'flex items-center gap-2 px-3 py-2',
          !won && 'text-muted-foreground'
        )}
      >
        <CoachAvatar name={c.name} draftPosition={c.draftPosition} size='sm' />
        <span className={cn('flex-1', won && 'font-semibold text-foreground')}>
          {c.name}
        </span>
        <span
          className={cn('tabular-nums', won && 'font-bold text-foreground')}
        >
          {score}
        </span>
      </div>
    )
  }
  return (
    <div>
      <Card className='gap-0 divide-y py-0'>
        {row(match.home, r.homeTotal)}
        {match.away !== null && row(match.away, r.awayTotal)}
      </Card>
      <p className='mt-1.5 text-xs text-muted-foreground'>{note}</p>
    </div>
  )
}

export function FinalsPage() {
  const view = useFinalsPage()
  if (view.state === 'loading')
    return (
      <PageShell title='Finals' loading={view.isLoading} error={view.error} />
    )
  if (view.state === 'not-started')
    return (
      <PageShell title='Finals' description={view.description}>
        <NotStarted message={view.message} />
      </PageShell>
    )
  const { season, premiers, sections, qualifiers, grandFinal } = view

  return (
    <PageShell title='Finals' description={view.description}>
      {premiers && (
        <Card className='mb-6 overflow-hidden bg-primary py-0 text-primary-foreground'>
          <CardContent className='flex flex-wrap items-center gap-4 p-6'>
            <Trophy className='size-12' />
            <div className='flex-1'>
              <p className='text-sm opacity-80'>{premiers.label}</p>
              <p className='text-3xl font-bold'>{premiers.coach.name}</p>
            </div>
            <CoachAvatar
              name={premiers.coach.name}
              draftPosition={premiers.coach.draftPosition}
              size='lg'
              className='ring-4 ring-primary-foreground/30'
            />
          </CardContent>
        </Card>
      )}
      <div
        className={cn(
          'grid gap-6 md:grid-cols-3',
          sections.length > 3 && 'lg:grid-cols-4'
        )}
      >
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className='mb-3 font-semibold'>{section.title}</h2>
            <div className='grid gap-4'>
              {section.games.map((g, i) => (
                <BracketGame
                  key={i}
                  season={season}
                  match={g.match}
                  note={g.note}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
      <h2 className='mt-8 mb-3 font-semibold'>Qualifiers</h2>
      <div className='flex flex-wrap gap-2'>
        {qualifiers.map((c, i) => (
          <span
            key={c.id}
            className='inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm'
          >
            <span className='text-muted-foreground'>{i + 1}</span>
            <CoachAvatar
              name={c.name}
              draftPosition={c.draftPosition}
              size='sm'
            />
            {c.name}
          </span>
        ))}
      </div>
      {grandFinal && (
        <>
          <h2 className='mt-8 mb-3 font-semibold'>{grandFinal.name} lineups</h2>
          <CountingKey rule={grandFinal.countingRule} />
          <MatchCard season={season} match={grandFinal.match} defaultOpen />
        </>
      )}
    </PageShell>
  )
}
