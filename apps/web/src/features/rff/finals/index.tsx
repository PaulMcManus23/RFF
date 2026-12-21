import { Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ladder, matchResult } from '@/lib/rff/compute'
import { placings } from '@/lib/rff/finals'
import { useSeason } from '@/lib/league/hooks'
import type { Match, Season } from '@/lib/rff/types'
import { Card, CardContent } from '@/components/ui/card'
import { CoachAvatar } from '../components/coach-avatar'
import { MatchCard } from '../components/match-card'
import { NotStarted } from '../components/not-started'
import { PageShell } from '../components/page-shell'

function BracketGame({ season, match, note }: { season: Season; match: Match; note: string }) {
  const r = matchResult(match, season.settings.teamScoring)
  const row = (id: string, score: number) => {
    const c = season.coaches.find((x) => x.id === id)!
    const won = r.winner === id
    return (
      <div className={cn('flex items-center gap-2 px-3 py-2', !won && 'text-muted-foreground')}>
        <CoachAvatar name={c.name} draftPosition={c.draftPosition} size='sm' />
        <span className={cn('flex-1', won && 'font-semibold text-foreground')}>{c.name}</span>
        <span className={cn('tabular-nums', won && 'font-bold text-foreground')}>{score}</span>
      </div>
    )
  }
  return (
    <div>
      <Card className='gap-0 divide-y py-0'>
        {row(match.home, r.homeTotal)}
        {row(match.away, r.awayTotal)}
      </Card>
      <p className='mt-1.5 text-xs text-muted-foreground'>{note}</p>
    </div>
  )
}

export function FinalsPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return <PageShell title='Finals' loading={isLoading} error={error} />
  if (!season.rounds.some((r) => r.stage === 'regular'))
    return (
      <PageShell title='Finals' description='Top 4, page playoff. The format is a season setting.'>
        <NotStarted message={`The ${season.season} finals follow the regular season.`} />
      </PageShell>
    )
  const wk1 = season.rounds.find((r) => r.stage === 'finals1')
  const pf = season.rounds.find((r) => r.stage === 'prelim')
  const gf = season.rounds.find((r) => r.stage === 'grand')
  const top4 = ladder(season).slice(0, 4)
  const place = placings(season)
  const champ = season.coaches.find((c) => c.id === place.first)

  return (
    <PageShell title='Finals' description='Top 4, page playoff. The format is a season setting.'>
      {champ && gf && (
        <Card className='mb-6 overflow-hidden bg-primary py-0 text-primary-foreground'>
          <CardContent className='flex flex-wrap items-center gap-4 p-6'>
            <Trophy className='size-12' />
            <div className='flex-1'>
              <p className='text-sm opacity-80'>{season.season} premiers · {gf.name}</p>
              <p className='text-3xl font-bold'>{champ.name}</p>
            </div>
            <CoachAvatar name={champ.name} draftPosition={champ.draftPosition} size='lg' className='ring-4 ring-primary-foreground/30' />
          </CardContent>
        </Card>
      )}
      <div className='grid gap-6 md:grid-cols-3'>
        <section>
          <h2 className='mb-3 font-semibold'>Week 1</h2>
          <div className='grid gap-4'>
            {wk1?.matches.map((m, i) => (
              <BracketGame
                key={i}
                season={season}
                match={m}
                note={i === 0 ? `1st v 2nd: winner straight to the ${gf?.name ?? 'GF'}` : '3rd v 4th: loser is out'}
              />
            ))}
          </div>
        </section>
        <section>
          <h2 className='mb-3 font-semibold'>Preliminary final</h2>
          {pf?.matches.map((m, i) => (
            <BracketGame key={i} season={season} match={m} note='Loser of 1v2 v winner of 3v4. Loser finishes 3rd.' />
          ))}
        </section>
        <section>
          <h2 className='mb-3 font-semibold'>{gf?.name ?? 'Grand final'}</h2>
          {gf?.matches.map((m, i) => (
            <BracketGame key={i} season={season} match={m} note='Winner takes 60% of the prize pool.' />
          ))}
        </section>
      </div>
      <h2 className='mt-8 mb-3 font-semibold'>Qualifiers</h2>
      <div className='flex flex-wrap gap-2'>
        {top4.map((r, i) => (
          <span key={r.coach.id} className='inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm'>
            <span className='text-muted-foreground'>{i + 1}</span>
            <CoachAvatar name={r.coach.name} draftPosition={r.coach.draftPosition} size='sm' />
            {r.coach.name}
          </span>
        ))}
      </div>
      {gf && (
        <>
          <h2 className='mt-8 mb-3 font-semibold'>{gf.name} lineups</h2>
          <MatchCard season={season} match={gf.matches[0]} defaultOpen />
        </>
      )}
    </PageShell>
  )
}
